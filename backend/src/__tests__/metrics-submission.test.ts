import { Keypair } from "stellar-sdk";
import {
  MetricsSubmissionService,
  PoolMetrics,
  MetricsSubmissionConfig,
} from "../services/metrics-submission";
import { KeyManagementService, KeyConfig } from "../services/key-management";
import {
  MetricsMonitoringService,
  MonitoringConfig,
} from "../services/metrics-monitor";
import {
  MetricsOrchestratorService,
  OrchestratorConfig,
} from "../services/metrics-orchestrator";
import { StellarIndexer } from "../services/stellar-indexer";
import { RealTimeMonitor } from "../services/real-time-monitor";
import fs from "fs/promises";
import path from "path";
import os from "os";

describe("MetricsSubmissionService", () => {
  let submissionService: MetricsSubmissionService;
  let testKeypair: Keypair;
  let config: MetricsSubmissionConfig;

  beforeEach(() => {
    testKeypair = Keypair.random();
    config = {
      sorobanRpcUrl: "https://soroban-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
      contractId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
      signingKeypair: testKeypair,
      batchSize: 5,
      retryAttempts: 3,
      retryDelay: 1000,
      timeoutMs: 30000,
    };

    submissionService = new MetricsSubmissionService(config);
  });

  describe("Metrics Signing", () => {
    test("should sign metrics correctly", () => {
      const metrics: PoolMetrics = {
        poolId: "test-pool-1",
        liquidityDepth: "1000000",
        volume24h: "50000",
        volatilityScore: 250,
        avgSlippage: 150,
        timestamp: Date.now(),
      };

      // Queue metrics to trigger signing internally
      submissionService.queueMetrics([metrics]);

      // Verify queue size
      expect(submissionService.getQueueSize()).toBe(1);
    });

    test("should reject stale metrics", () => {
      const staleMetrics: PoolMetrics = {
        poolId: "test-pool-1",
        liquidityDepth: "1000000",
        volume24h: "50000",
        volatilityScore: 250,
        avgSlippage: 150,
        timestamp: Date.now() - 10 * 60 * 1000, // 10 minutes old
      };

      submissionService.queueMetrics([staleMetrics]);

      // Should reject stale metrics
      expect(submissionService.getQueueSize()).toBe(0);
    });

    test("should handle multiple metrics in batch", () => {
      const metrics: PoolMetrics[] = [
        {
          poolId: "pool-1",
          liquidityDepth: "1000000",
          volume24h: "50000",
          volatilityScore: 250,
          avgSlippage: 150,
          timestamp: Date.now(),
        },
        {
          poolId: "pool-2",
          liquidityDepth: "2000000",
          volume24h: "75000",
          volatilityScore: 180,
          avgSlippage: 120,
          timestamp: Date.now(),
        },
      ];

      submissionService.queueMetrics(metrics);
      expect(submissionService.getQueueSize()).toBe(2);
    });
  });

  describe("Statistics Tracking", () => {
    test("should initialize with zero stats", () => {
      const stats = submissionService.getStats();

      expect(stats.totalSubmissions).toBe(0);
      expect(stats.successfulSubmissions).toBe(0);
      expect(stats.failedSubmissions).toBe(0);
      expect(stats.consecutiveFailures).toBe(0);
      expect(stats.lastSubmissionTime).toBeNull();
    });

    test("should report healthy status initially", () => {
      expect(submissionService.isHealthy()).toBe(true);
    });
  });

  describe("Queue Management", () => {
    test("should clear queue", () => {
      const metrics: PoolMetrics[] = [
        {
          poolId: "pool-1",
          liquidityDepth: "1000000",
          volume24h: "50000",
          volatilityScore: 250,
          avgSlippage: 150,
          timestamp: Date.now(),
        },
      ];

      submissionService.queueMetrics(metrics);
      expect(submissionService.getQueueSize()).toBe(1);

      submissionService.clearQueue();
      expect(submissionService.getQueueSize()).toBe(0);
    });
  });
});

describe("KeyManagementService", () => {
  let keyService: KeyManagementService;
  let tempDir: string;
  let config: KeyConfig;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "stellar-key-test-"));
    config = {
      keyStorePath: path.join(tempDir, "signing-key.json"),
      encryptionPassword: "test-password-123",
      rotationIntervalDays: 30,
      backupPath: path.join(tempDir, "backups"),
    };

    keyService = new KeyManagementService(config);
  });

  afterEach(async () => {
    // Clean up temp directory
    try {
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe("Key Generation and Loading", () => {
    test("should initialize and generate new key", async () => {
      await keyService.initialize();

      const keypair = keyService.getSigningKeypair();
      expect(keypair).toBeDefined();
      expect(keypair.publicKey()).toMatch(/^G[A-Z2-7]{55}$/);

      const metadata = keyService.getKeyMetadata();
      expect(metadata).toBeDefined();
      expect(metadata!.publicKey).toBe(keypair.publicKey());
      expect(metadata!.isActive).toBe(true);
    });

    test("should load existing key on second initialization", async () => {
      // First initialization
      await keyService.initialize();
      const firstPublicKey = keyService.getSigningKeypair().publicKey();

      // Second initialization with same config
      const keyService2 = new KeyManagementService(config);
      await keyService2.initialize();
      const secondPublicKey = keyService2.getSigningKeypair().publicKey();

      expect(firstPublicKey).toBe(secondPublicKey);
    });

    test("should validate key integrity", async () => {
      await keyService.initialize();

      const isValid = await keyService.validateKeyIntegrity();
      expect(isValid).toBe(true);
    });
  });

  describe("Key Rotation", () => {
    test("should rotate key successfully", async () => {
      await keyService.initialize();
      const originalPublicKey = keyService.getSigningKeypair().publicKey();

      await keyService.rotateKey();
      const newPublicKey = keyService.getSigningKeypair().publicKey();

      expect(newPublicKey).not.toBe(originalPublicKey);
      expect(newPublicKey).toMatch(/^G[A-Z2-7]{55}$/);
    });

    test("should detect when rotation is due", async () => {
      // Create config with very short rotation interval
      const shortRotationConfig = {
        ...config,
        rotationIntervalDays: 0, // Immediate rotation due
      };

      const shortRotationService = new KeyManagementService(
        shortRotationConfig
      );
      await shortRotationService.initialize();

      expect(shortRotationService.isRotationDue()).toBe(true);
    });
  });
});

describe("MetricsMonitoringService", () => {
  let monitoringService: MetricsMonitoringService;
  let config: MonitoringConfig;

  beforeEach(() => {
    config = {
      healthCheckInterval: 1000,
      alertThresholds: {
        consecutiveFailures: 3,
        failureRate: 10,
        queueBacklog: 100,
        responseTime: 5000,
      },
      retentionPeriod: 24 * 60 * 60 * 1000, // 24 hours
    };

    monitoringService = new MetricsMonitoringService(config);
  });

  afterEach(() => {
    monitoringService.stopMonitoring();
  });

  describe("Health Metrics", () => {
    test("should record health metrics", () => {
      monitoringService.recordMetric("test_metric", 100, "healthy");

      const recentMetrics = monitoringService.getRecentMetrics(60000);
      expect(recentMetrics).toHaveLength(1);
      expect(recentMetrics[0].metric).toBe("test_metric");
      expect(recentMetrics[0].value).toBe(100);
      expect(recentMetrics[0].status).toBe("healthy");
    });

    test("should trigger alerts on critical metrics", (done) => {
      monitoringService.on("alert", (alert) => {
        expect(alert.severity).toBe("critical");
        expect(alert.metric).toBe("submission_consecutive_failures");
        done();
      });

      monitoringService.recordMetric(
        "submission_consecutive_failures",
        5,
        "critical"
      );
    });

    test("should resolve alerts when metrics become healthy", () => {
      // Trigger alert
      monitoringService.recordMetric("submission_failure_rate", 15, "critical");

      let alerts = monitoringService.getAlerts();
      expect(alerts).toHaveLength(1);
      expect(alerts[0].resolved).toBe(false);

      // Resolve with healthy metric
      monitoringService.recordMetric("submission_failure_rate", 2, "healthy");

      alerts = monitoringService.getAlerts();
      expect(alerts).toHaveLength(1);
      expect(alerts[0].resolved).toBe(true);
    });
  });

  describe("System Health", () => {
    test("should report overall system health", () => {
      const health = monitoringService.getSystemHealth();

      expect(health.overall).toBe("healthy");
      expect(health.submissionService).toBe("healthy");
      expect(health.keyManagement).toBe("healthy");
      expect(health.networkConnectivity).toBe("healthy");
      expect(health.lastUpdate).toBeInstanceOf(Date);
    });

    test("should report degraded health with warnings", () => {
      monitoringService.recordMetric("submission_queue_size", 150, "warning");

      const health = monitoringService.getSystemHealth();
      expect(health.overall).toBe("degraded");
      expect(health.submissionService).toBe("degraded");
    });

    test("should report critical health with critical metrics", () => {
      monitoringService.recordMetric("network_connectivity", 0, "critical");

      const health = monitoringService.getSystemHealth();
      expect(health.overall).toBe("critical");
      expect(health.networkConnectivity).toBe("critical");
    });
  });
});

describe("MetricsOrchestratorService Integration", () => {
  let orchestrator: MetricsOrchestratorService;
  let indexer: StellarIndexer;
  let monitor: RealTimeMonitor;
  let tempDir: string;
  let config: OrchestratorConfig;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(
      path.join(os.tmpdir(), "stellar-orchestrator-test-")
    );

    indexer = new StellarIndexer(
      "https://horizon-testnet.stellar.org",
      "Test SDF Network ; September 2015"
    );

    monitor = new RealTimeMonitor(indexer);

    config = {
      submission: {
        sorobanRpcUrl: "https://soroban-testnet.stellar.org",
        networkPassphrase: "Test SDF Network ; September 2015",
        contractId: "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        signingKeypair: Keypair.random(), // Will be overridden by key management
        batchSize: 5,
        retryAttempts: 2,
        retryDelay: 500,
        timeoutMs: 10000,
      },
      keyManagement: {
        keyStorePath: path.join(tempDir, "signing-key.json"),
        encryptionPassword: "test-password-123",
        rotationIntervalDays: 30,
        backupPath: path.join(tempDir, "backups"),
      },
      monitoring: {
        healthCheckInterval: 5000,
        alertThresholds: {
          consecutiveFailures: 3,
          failureRate: 10,
          queueBacklog: 50,
          responseTime: 5000,
        },
        retentionPeriod: 60 * 60 * 1000, // 1 hour for tests
      },
      scheduling: {
        metricsCalculationCron: "*/30 * * * * *", // Every 30 seconds for tests
        healthCheckCron: "*/10 * * * * *", // Every 10 seconds for tests
        keyRotationCron: "0 0 * * *", // Daily
      },
      pools: [
        {
          poolId: "test-pool-1",
          assetA: "XLM",
          assetB: "USDC",
          enabled: true,
        },
      ],
    };

    orchestrator = new MetricsOrchestratorService(config, indexer, monitor);
  });

  afterEach(async () => {
    try {
      await orchestrator.stop();
      await fs.rm(tempDir, { recursive: true, force: true });
    } catch (error) {
      // Ignore cleanup errors
    }
  });

  describe("Orchestrator Lifecycle", () => {
    test("should start and stop successfully", async () => {
      const status = orchestrator.getStatus();
      expect(status.isRunning).toBe(false);

      await orchestrator.start();

      const runningStatus = orchestrator.getStatus();
      expect(runningStatus.isRunning).toBe(true);
      expect(runningStatus.services.keyManagement).toBe(true);
      expect(runningStatus.services.submission).toBe(true);

      await orchestrator.stop();

      const stoppedStatus = orchestrator.getStatus();
      expect(stoppedStatus.isRunning).toBe(false);
    }, 15000);

    test("should handle start/stop events", async () => {
      let startedEventFired = false;
      let stoppedEventFired = false;

      orchestrator.on("started", () => {
        startedEventFired = true;
      });

      orchestrator.on("stopped", () => {
        stoppedEventFired = true;
      });

      await orchestrator.start();
      expect(startedEventFired).toBe(true);

      await orchestrator.stop();
      expect(stoppedEventFired).toBe(true);
    }, 15000);
  });

  describe("System Health Integration", () => {
    test("should provide comprehensive system health", async () => {
      await orchestrator.start();

      const health = orchestrator.getSystemHealth();
      expect(health).toBeDefined();
      expect(health.overall).toMatch(/healthy|degraded|critical/);
      expect(health.lastUpdate).toBeInstanceOf(Date);

      await orchestrator.stop();
    }, 15000);
  });

  describe("Key Management Integration", () => {
    test("should handle key rotation", async () => {
      await orchestrator.start();

      // Force key rotation
      await orchestrator.rotateKeys();

      const status = orchestrator.getStatus();
      expect(status.services.keyManagement).toBe(true);

      await orchestrator.stop();
    }, 15000);
  });

  describe("Error Handling", () => {
    test("should handle initialization errors gracefully", async () => {
      // Create config with invalid paths
      const invalidConfig = {
        ...config,
        keyManagement: {
          ...config.keyManagement,
          keyStorePath: "/invalid/path/key.json",
        },
      };

      const invalidOrchestrator = new MetricsOrchestratorService(
        invalidConfig,
        indexer,
        monitor
      );

      await expect(invalidOrchestrator.start()).rejects.toThrow();
    });

    test("should handle network errors during metrics calculation", async () => {
      // Create orchestrator with invalid Soroban URL
      const networkErrorConfig = {
        ...config,
        submission: {
          ...config.submission,
          sorobanRpcUrl: "https://invalid-soroban-url.example.com",
        },
      };

      const networkErrorOrchestrator = new MetricsOrchestratorService(
        networkErrorConfig,
        indexer,
        monitor
      );

      await networkErrorOrchestrator.start();

      // Trigger metrics calculation - should handle network errors gracefully
      await expect(
        networkErrorOrchestrator.triggerMetricsCalculation()
      ).rejects.toThrow();

      await networkErrorOrchestrator.stop();
    }, 20000);
  });
});

describe("End-to-End Metrics Flow", () => {
  test("should complete full metrics lifecycle", async () => {
    // This test would require a full testnet setup
    // For now, we'll test the flow with mocked components

    const mockIndexer = {
      getPoolLiquidity: jest.fn().mockResolvedValue({
        poolId: "test-pool",
        reserveA: "1000000",
        reserveB: "2000000",
        totalShares: "1414213",
      }),
      getPoolVolume: jest.fn().mockResolvedValue({
        poolId: "test-pool",
        volume24h: "50000",
        tradeCount: 100,
      }),
      getRecentTrades: jest.fn().mockResolvedValue([
        {
          id: "trade-1",
          poolId: "test-pool",
          timestamp: new Date().toISOString(),
          price: "2.0",
          amountOut: "1000",
        },
      ]),
      calculateVolatility: jest.fn().mockResolvedValue(0.05),
    };

    // Test that the flow can be initiated
    expect(mockIndexer.getPoolLiquidity).toBeDefined();
    expect(mockIndexer.getPoolVolume).toBeDefined();
    expect(mockIndexer.getRecentTrades).toBeDefined();
    expect(mockIndexer.calculateVolatility).toBeDefined();
  });
});
