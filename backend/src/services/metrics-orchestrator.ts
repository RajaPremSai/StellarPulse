import { EventEmitter } from "events";
import cron from "node-cron";
import { logger } from "../utils/logger";
import {
  MetricsSubmissionService,
  PoolMetrics,
  MetricsSubmissionConfig,
} from "./metrics-submission";
import { KeyManagementService, KeyConfig } from "./key-management";
import { MetricsMonitoringService, MonitoringConfig } from "./metrics-monitor";
import { StellarIndexer } from "./stellar-indexer";
import { RealTimeMonitor } from "./real-time-monitor";

export interface OrchestratorConfig {
  submission: MetricsSubmissionConfig;
  keyManagement: KeyConfig;
  monitoring: MonitoringConfig;
  scheduling: {
    metricsCalculationCron: string;
    healthCheckCron: string;
    keyRotationCron: string;
  };
  pools: Array<{
    poolId: string;
    assetA: string;
    assetB: string;
    enabled: boolean;
  }>;
}

export interface OrchestratorStatus {
  isRunning: boolean;
  services: {
    submission: boolean;
    keyManagement: boolean;
    monitoring: boolean;
    indexer: boolean;
  };
  lastMetricsCalculation: Date | null;
  lastSubmission: Date | null;
  queueSize: number;
  systemHealth: any;
}

/**
 * Orchestrator service that coordinates metrics calculation, signing, and submission
 */
export class MetricsOrchestratorService extends EventEmitter {
  private config: OrchestratorConfig;
  private submissionService: MetricsSubmissionService;
  private keyManagementService: KeyManagementService;
  private monitoringService: MetricsMonitoringService;
  private indexer: StellarIndexer;
  private monitor: RealTimeMonitor;

  private isRunning: boolean = false;
  private scheduledJobs: Map<string, cron.ScheduledTask> = new Map();
  private lastMetricsCalculation: Date | null = null;
  private lastSubmission: Date | null = null;

  constructor(
    config: OrchestratorConfig,
    indexer: StellarIndexer,
    monitor: RealTimeMonitor
  ) {
    super();
    this.config = config;
    this.indexer = indexer;
    this.monitor = monitor;

    // Initialize services
    this.keyManagementService = new KeyManagementService(config.keyManagement);
    this.monitoringService = new MetricsMonitoringService(config.monitoring);

    // Submission service will be initialized after key management
    this.submissionService = null as any;

    this.setupEventListeners();

    logger.info("MetricsOrchestratorService initialized");
  }

  /**
   * Initialize and start the orchestrator
   */
  public async start(): Promise<void> {
    try {
      if (this.isRunning) {
        logger.warn("Orchestrator already running");
        return;
      }

      logger.info("Starting metrics orchestrator...");

      // Initialize key management first
      await this.keyManagementService.initialize();

      // Initialize submission service with signing keypair
      const signingKeypair = this.keyManagementService.getSigningKeypair();
      this.submissionService = new MetricsSubmissionService({
        ...this.config.submission,
        signingKeypair,
      });

      // Start monitoring
      this.monitoringService.startMonitoring();

      // Schedule jobs
      this.scheduleJobs();

      // Start real-time monitoring
      this.monitor.start();

      this.isRunning = true;

      logger.info("Metrics orchestrator started successfully");
      this.emit("started");

      // Perform initial metrics calculation
      await this.calculateAndSubmitMetrics();
    } catch (error) {
      logger.error("Failed to start metrics orchestrator:", error);
      throw error;
    }
  }

  /**
   * Stop the orchestrator
   */
  public async stop(): Promise<void> {
    try {
      if (!this.isRunning) {
        return;
      }

      logger.info("Stopping metrics orchestrator...");

      // Stop scheduled jobs
      this.stopScheduledJobs();

      // Stop monitoring
      this.monitoringService.stopMonitoring();

      // Stop real-time monitoring
      this.monitor.stop();

      this.isRunning = false;

      logger.info("Metrics orchestrator stopped");
      this.emit("stopped");
    } catch (error) {
      logger.error("Error stopping metrics orchestrator:", error);
      throw error;
    }
  }

  /**
   * Get orchestrator status
   */
  public getStatus(): OrchestratorStatus {
    return {
      isRunning: this.isRunning,
      services: {
        submission: this.submissionService !== null,
        keyManagement: this.keyManagementService.getKeyMetadata() !== null,
        monitoring: this.monitoringService.listenerCount("healthCheck") > 0,
        indexer: true, // Assume indexer is always available
      },
      lastMetricsCalculation: this.lastMetricsCalculation,
      lastSubmission: this.lastSubmission,
      queueSize: this.submissionService?.getQueueSize() || 0,
      systemHealth: this.monitoringService.getSystemHealth(),
    };
  }

  /**
   * Manually trigger metrics calculation and submission
   */
  public async triggerMetricsCalculation(): Promise<void> {
    if (!this.isRunning) {
      throw new Error("Orchestrator not running");
    }

    await this.calculateAndSubmitMetrics();
  }

  /**
   * Get system health information
   */
  public getSystemHealth(): any {
    return this.monitoringService.getSystemHealth();
  }

  /**
   * Force key rotation
   */
  public async rotateKeys(): Promise<void> {
    if (!this.isRunning) {
      throw new Error("Orchestrator not running");
    }

    logger.info("Manual key rotation triggered");
    await this.performKeyRotation();
  }

  /**
   * Calculate and submit metrics for all enabled pools
   */
  private async calculateAndSubmitMetrics(): Promise<void> {
    try {
      logger.info("Starting metrics calculation and submission");
      const startTime = Date.now();

      const enabledPools = this.config.pools.filter((pool) => pool.enabled);
      const metrics: PoolMetrics[] = [];

      // Calculate metrics for each pool
      for (const poolConfig of enabledPools) {
        try {
          const poolMetrics = await this.calculatePoolMetrics(poolConfig);
          metrics.push(poolMetrics);

          logger.debug("Pool metrics calculated", {
            poolId: poolConfig.poolId,
            healthScore: this.calculateHealthScore(poolMetrics),
          });
        } catch (error) {
          logger.error(
            `Failed to calculate metrics for pool ${poolConfig.poolId}:`,
            error
          );

          // Record monitoring metric for failed calculation
          this.monitoringService.recordMetric(
            "metrics_calculation_error",
            1,
            "warning",
            {
              poolId: poolConfig.poolId,
              error: error instanceof Error ? error.message : String(error),
            }
          );
        }
      }

      if (metrics.length > 0) {
        // Queue metrics for submission
        this.submissionService.queueMetrics(metrics);

        // Process submission queue
        await this.submissionService.processQueue();

        this.lastSubmission = new Date();
      }

      this.lastMetricsCalculation = new Date();
      const duration = Date.now() - startTime;

      logger.info("Metrics calculation and submission completed", {
        poolsProcessed: metrics.length,
        duration,
        queueSize: this.submissionService.getQueueSize(),
      });

      // Record monitoring metrics
      this.monitoringService.recordMetric(
        "metrics_calculation_duration",
        duration,
        duration > 30000 ? "warning" : "healthy",
        { poolsProcessed: metrics.length }
      );

      this.emit("metricsCalculated", { metrics, duration });
    } catch (error) {
      logger.error("Metrics calculation and submission failed:", error);

      this.monitoringService.recordMetric(
        "metrics_calculation_error",
        1,
        "critical",
        { error: error instanceof Error ? error.message : String(error) }
      );

      throw error;
    }
  }

  /**
   * Calculate metrics for a specific pool
   */
  private async calculatePoolMetrics(poolConfig: any): Promise<PoolMetrics> {
    try {
      // Get pool liquidity data
      const liquidityData = await this.indexer.getPoolLiquidity(
        poolConfig.poolId
      );

      // Get volume data
      const volumeData = await this.indexer.getPoolVolume(
        poolConfig.poolId,
        "24h"
      );

      // Get recent trades for volatility calculation
      const recentTrades = await this.indexer.getRecentTrades(
        poolConfig.poolId,
        100
      );

      // Calculate volatility from price data
      const pricePoints = recentTrades.map((trade) => ({
        timestamp: trade.timestamp,
        price: trade.price,
        volume: trade.amountOut,
      }));

      const volatility = await this.indexer.calculateVolatility(pricePoints);

      // Calculate average slippage (simplified calculation)
      const avgSlippage = await this.calculateAverageSlippage(poolConfig);

      // Convert to contract-compatible format
      const liquidityDepth =
        this.parseAmount(liquidityData.reserveA) +
        this.parseAmount(liquidityData.reserveB);
      const volume24h = this.parseAmount(volumeData.volume24h);

      return {
        poolId: poolConfig.poolId,
        liquidityDepth: liquidityDepth.toString(),
        volume24h: volume24h.toString(),
        volatilityScore: Math.round(volatility * 100), // Convert to basis points
        avgSlippage: Math.round(avgSlippage * 100), // Convert to basis points
        timestamp: Date.now(),
      };
    } catch (error) {
      logger.error(
        `Error calculating metrics for pool ${poolConfig.poolId}:`,
        error
      );
      throw error;
    }
  }

  /**
   * Calculate average slippage for a pool
   */
  private async calculateAverageSlippage(poolConfig: any): Promise<number> {
    try {
      // This is a simplified implementation
      // In production, you'd want to calculate slippage for various trade sizes
      const testTradeSize = 1000; // Test with $1000 equivalent

      // For now, return a mock value based on pool characteristics
      // Real implementation would use order book analysis
      return Math.random() * 0.05; // 0-5% slippage
    } catch (error) {
      logger.warn(
        `Could not calculate slippage for pool ${poolConfig.poolId}:`,
        error
      );
      return 0.01; // Default 1% slippage
    }
  }

  /**
   * Calculate health score from metrics
   */
  private calculateHealthScore(metrics: PoolMetrics): number {
    // Simplified health score calculation
    // Real implementation would use the weighted formula from design document
    const liquidityScore =
      Math.min(parseFloat(metrics.liquidityDepth) / 1000000, 1) * 4000; // 40% weight
    const volumeScore =
      Math.min(parseFloat(metrics.volume24h) / 100000, 1) * 3000; // 30% weight
    const stabilityScore = Math.max(0, 10000 - metrics.volatilityScore) * 0.2; // 20% weight
    const efficiencyScore = Math.max(0, 10000 - metrics.avgSlippage) * 0.1; // 10% weight

    return Math.round(
      liquidityScore + volumeScore + stabilityScore + efficiencyScore
    );
  }

  /**
   * Parse amount string to number
   */
  private parseAmount(amount: string): number {
    return parseFloat(amount) || 0;
  }

  /**
   * Perform key rotation
   */
  private async performKeyRotation(): Promise<void> {
    try {
      logger.info("Starting key rotation process");

      // Rotate the key
      await this.keyManagementService.rotateKey();

      // Update submission service with new keypair
      const newKeypair = this.keyManagementService.getSigningKeypair();
      this.submissionService = new MetricsSubmissionService({
        ...this.config.submission,
        signingKeypair: newKeypair,
      });

      logger.info("Key rotation completed successfully");
      this.emit("keyRotated");
    } catch (error) {
      logger.error("Key rotation failed:", error);

      this.monitoringService.recordMetric("key_rotation_error", 1, "critical", {
        error: error instanceof Error ? error.message : String(error),
      });

      throw error;
    }
  }

  /**
   * Perform health checks
   */
  private async performHealthChecks(): Promise<void> {
    try {
      // Check key management health
      const keyMetadata = this.keyManagementService.getKeyMetadata();
      const isKeyHealthy =
        await this.keyManagementService.validateKeyIntegrity();
      const isRotationDue = this.keyManagementService.isRotationDue();

      this.monitoringService.monitorKeyManagement(isKeyHealthy, isRotationDue);

      // Check submission service health
      if (this.submissionService) {
        const stats = this.submissionService.getStats();
        const queueSize = this.submissionService.getQueueSize();

        this.monitoringService.monitorSubmissionService(stats, queueSize);
      }

      // Test network connectivity
      const networkStartTime = Date.now();
      try {
        // Simple network test - could be enhanced with actual Soroban RPC call
        const response = await fetch(this.config.submission.sorobanRpcUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", method: "getHealth", id: 1 }),
        });

        const responseTime = Date.now() - networkStartTime;
        this.monitoringService.monitorNetworkConnectivity(
          responseTime,
          response.ok
        );
      } catch (error) {
        const responseTime = Date.now() - networkStartTime;
        this.monitoringService.monitorNetworkConnectivity(
          responseTime,
          false,
          error instanceof Error ? error.message : String(error)
        );
      }
    } catch (error) {
      logger.error("Health check failed:", error);
    }
  }

  /**
   * Schedule recurring jobs
   */
  private scheduleJobs(): void {
    // Metrics calculation job
    const metricsJob = cron.schedule(
      this.config.scheduling.metricsCalculationCron,
      () => this.calculateAndSubmitMetrics(),
      { scheduled: false }
    );
    this.scheduledJobs.set("metrics", metricsJob);

    // Health check job
    const healthJob = cron.schedule(
      this.config.scheduling.healthCheckCron,
      () => this.performHealthChecks(),
      { scheduled: false }
    );
    this.scheduledJobs.set("health", healthJob);

    // Key rotation job
    const keyRotationJob = cron.schedule(
      this.config.scheduling.keyRotationCron,
      async () => {
        if (this.keyManagementService.isRotationDue()) {
          await this.performKeyRotation();
        }
      },
      { scheduled: false }
    );
    this.scheduledJobs.set("keyRotation", keyRotationJob);

    // Start all jobs
    this.scheduledJobs.forEach((job, name) => {
      job.start();
      logger.info(`Scheduled job started: ${name}`);
    });
  }

  /**
   * Stop all scheduled jobs
   */
  private stopScheduledJobs(): void {
    this.scheduledJobs.forEach((job, name) => {
      job.stop();
      logger.info(`Scheduled job stopped: ${name}`);
    });
    this.scheduledJobs.clear();
  }

  /**
   * Set up event listeners
   */
  private setupEventListeners(): void {
    // Monitor events
    this.monitoringService.on("alert", (alert) => {
      logger.warn("Monitoring alert:", alert);
      this.emit("alert", alert);
    });

    this.monitoringService.on("alertResolved", (alert) => {
      logger.info("Alert resolved:", alert);
      this.emit("alertResolved", alert);
    });

    // Health check events
    this.monitoringService.on("healthCheck", () => {
      this.performHealthChecks();
    });

    // Real-time monitor events
    this.monitor.on("poolMetrics", (metrics) => {
      // Could trigger immediate recalculation for significant changes
      logger.debug("Real-time pool metrics update:", metrics);
    });

    this.monitor.on("significantChange", (change) => {
      logger.info("Significant pool change detected:", change);
      // Could trigger immediate metrics recalculation
    });

    this.monitor.on("error", (error) => {
      logger.error("Real-time monitor error:", error);
      this.monitoringService.recordMetric("monitor_error", 1, "warning", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
  }
}
