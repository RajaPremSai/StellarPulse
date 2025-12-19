import { Keypair } from "stellar-sdk";
import { OrchestratorConfig } from "../services/metrics-orchestrator";

/**
 * Configuration factory for metrics submission services
 */
export class MetricsConfigFactory {
  /**
   * Create configuration for development environment
   */
  static createDevelopmentConfig(): OrchestratorConfig {
    return {
      submission: {
        sorobanRpcUrl:
          process.env.SOROBAN_RPC_URL || "https://soroban-testnet.stellar.org",
        networkPassphrase:
          process.env.STELLAR_NETWORK_PASSPHRASE ||
          "Test SDF Network ; September 2015",
        contractId:
          process.env.INCENTIVE_MANAGER_CONTRACT_ID ||
          "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        signingKeypair: Keypair.random(), // Will be overridden by key management
        batchSize: parseInt(process.env.METRICS_BATCH_SIZE || "10"),
        retryAttempts: parseInt(process.env.METRICS_RETRY_ATTEMPTS || "3"),
        retryDelay: parseInt(process.env.METRICS_RETRY_DELAY || "2000"),
        timeoutMs: parseInt(process.env.METRICS_TIMEOUT_MS || "30000"),
      },
      keyManagement: {
        keyStorePath:
          process.env.METRICS_KEY_STORE_PATH ||
          "./keys/metrics-signing-key.json",
        encryptionPassword: process.env.METRICS_KEY_PASSWORD,
        rotationIntervalDays: parseInt(
          process.env.KEY_ROTATION_INTERVAL_DAYS || "30"
        ),
        backupPath: process.env.METRICS_KEY_BACKUP_PATH || "./keys/backups",
      },
      monitoring: {
        healthCheckInterval: parseInt(
          process.env.HEALTH_CHECK_INTERVAL || "60000"
        ), // 1 minute
        alertThresholds: {
          consecutiveFailures: parseInt(
            process.env.ALERT_CONSECUTIVE_FAILURES || "5"
          ),
          failureRate: parseFloat(process.env.ALERT_FAILURE_RATE || "20"), // 20%
          queueBacklog: parseInt(process.env.ALERT_QUEUE_BACKLOG || "100"),
          responseTime: parseInt(process.env.ALERT_RESPONSE_TIME || "10000"), // 10 seconds
        },
        retentionPeriod: parseInt(
          process.env.METRICS_RETENTION_PERIOD || "86400000"
        ), // 24 hours
      },
      scheduling: {
        metricsCalculationCron:
          process.env.METRICS_CALCULATION_CRON || "*/5 * * * *", // Every 5 minutes
        healthCheckCron: process.env.HEALTH_CHECK_CRON || "*/2 * * * *", // Every 2 minutes
        keyRotationCron: process.env.KEY_ROTATION_CRON || "0 2 * * *", // Daily at 2 AM
      },
      pools: this.getPoolsFromEnvironment(),
    };
  }

  /**
   * Create configuration for production environment
   */
  static createProductionConfig(): OrchestratorConfig {
    const config = this.createDevelopmentConfig();

    // Production-specific overrides
    return {
      ...config,
      submission: {
        ...config.submission,
        sorobanRpcUrl:
          process.env.SOROBAN_RPC_URL || "https://soroban-mainnet.stellar.org",
        networkPassphrase:
          process.env.STELLAR_NETWORK_PASSPHRASE ||
          "Public Global Stellar Network ; September 2015",
        retryAttempts: 5, // More retries in production
        timeoutMs: 60000, // Longer timeout in production
      },
      monitoring: {
        ...config.monitoring,
        healthCheckInterval: 30000, // More frequent health checks
        alertThresholds: {
          ...config.monitoring.alertThresholds,
          consecutiveFailures: 3, // Lower threshold in production
          failureRate: 10, // Lower failure rate threshold
        },
      },
      scheduling: {
        ...config.scheduling,
        metricsCalculationCron: "*/2 * * * *", // More frequent in production
      },
    };
  }

  /**
   * Create configuration for testing environment
   */
  static createTestConfig(): OrchestratorConfig {
    const config = this.createDevelopmentConfig();

    return {
      ...config,
      submission: {
        ...config.submission,
        batchSize: 2, // Smaller batches for testing
        retryAttempts: 1, // Fewer retries for faster tests
        retryDelay: 100, // Shorter delays for testing
        timeoutMs: 5000, // Shorter timeout for tests
      },
      keyManagement: {
        ...config.keyManagement,
        keyStorePath: "./test-keys/metrics-signing-key.json",
        rotationIntervalDays: 1, // Short rotation for testing
        backupPath: "./test-keys/backups",
      },
      monitoring: {
        ...config.monitoring,
        healthCheckInterval: 1000, // Very frequent for tests
        retentionPeriod: 60000, // Short retention for tests
      },
      scheduling: {
        ...config.scheduling,
        metricsCalculationCron: "*/10 * * * * *", // Every 10 seconds for tests
        healthCheckCron: "*/5 * * * * *", // Every 5 seconds for tests
      },
      pools: [
        {
          poolId: "test-pool-1",
          assetA: "XLM",
          assetB: "USDC",
          enabled: true,
        },
        {
          poolId: "test-pool-2",
          assetA: "XLM",
          assetB: "EURC",
          enabled: false, // Disabled for testing
        },
      ],
    };
  }

  /**
   * Get pool configurations from environment variables
   */
  private static getPoolsFromEnvironment(): Array<{
    poolId: string;
    assetA: string;
    assetB: string;
    enabled: boolean;
  }> {
    const poolsConfig = process.env.MONITORED_POOLS;

    if (!poolsConfig) {
      // Default pools for Stellar testnet
      return [
        {
          poolId: process.env.USDC_XLM_POOL_ID || "default-usdc-xlm-pool",
          assetA: "XLM",
          assetB: "USDC",
          enabled: true,
        },
        {
          poolId: process.env.EURC_XLM_POOL_ID || "default-eurc-xlm-pool",
          assetA: "XLM",
          assetB: "EURC",
          enabled: true,
        },
      ];
    }

    try {
      return JSON.parse(poolsConfig);
    } catch (error) {
      console.warn("Invalid MONITORED_POOLS configuration, using defaults");
      return [
        {
          poolId: "default-pool",
          assetA: "XLM",
          assetB: "USDC",
          enabled: true,
        },
      ];
    }
  }

  /**
   * Validate configuration
   */
  static validateConfig(config: OrchestratorConfig): void {
    const errors: string[] = [];

    // Validate submission config
    if (!config.submission.sorobanRpcUrl) {
      errors.push("Missing Soroban RPC URL");
    }
    if (!config.submission.contractId) {
      errors.push("Missing contract ID");
    }
    if (config.submission.batchSize <= 0) {
      errors.push("Batch size must be positive");
    }
    if (config.submission.retryAttempts < 0) {
      errors.push("Retry attempts cannot be negative");
    }

    // Validate key management config
    if (!config.keyManagement.keyStorePath) {
      errors.push("Missing key store path");
    }
    if (config.keyManagement.rotationIntervalDays <= 0) {
      errors.push("Key rotation interval must be positive");
    }

    // Validate monitoring config
    if (config.monitoring.healthCheckInterval <= 0) {
      errors.push("Health check interval must be positive");
    }
    if (
      config.monitoring.alertThresholds.failureRate < 0 ||
      config.monitoring.alertThresholds.failureRate > 100
    ) {
      errors.push("Failure rate threshold must be between 0 and 100");
    }

    // Validate pools
    if (!config.pools || config.pools.length === 0) {
      errors.push("At least one pool must be configured");
    }

    const enabledPools = config.pools.filter((pool) => pool.enabled);
    if (enabledPools.length === 0) {
      errors.push("At least one pool must be enabled");
    }

    if (errors.length > 0) {
      throw new Error(`Configuration validation failed: ${errors.join(", ")}`);
    }
  }
}

/**
 * Environment-specific configuration loader
 */
export function loadMetricsConfig(): OrchestratorConfig {
  const environment = process.env.NODE_ENV || "development";

  let config: OrchestratorConfig;

  switch (environment) {
    case "production":
      config = MetricsConfigFactory.createProductionConfig();
      break;
    case "test":
      config = MetricsConfigFactory.createTestConfig();
      break;
    default:
      config = MetricsConfigFactory.createDevelopmentConfig();
  }

  // Validate configuration
  MetricsConfigFactory.validateConfig(config);

  return config;
}
