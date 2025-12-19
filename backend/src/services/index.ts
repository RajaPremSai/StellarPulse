import { StellarIndexer } from "./stellar-indexer";
import { RealTimeMonitor } from "./real-time-monitor";
import { MetricsSubmissionService } from "./metrics-submission";
import { KeyManagementService } from "./key-management";
import { MetricsMonitoringService } from "./metrics-monitor";
import { MetricsOrchestratorService } from "./metrics-orchestrator";
import { logger } from "../utils/logger";

export {
  StellarIndexer,
  RealTimeMonitor,
  MetricsSubmissionService,
  KeyManagementService,
  MetricsMonitoringService,
  MetricsOrchestratorService,
};
export * from "./stellar-indexer";
export * from "./real-time-monitor";
export * from "./metrics-submission";
export * from "./key-management";
export * from "./metrics-monitor";
export * from "./metrics-orchestrator";

/**
 * Service factory for creating and configuring indexing services
 */
export class IndexingServiceFactory {
  private static instance: IndexingServiceFactory;
  private indexer: StellarIndexer | null = null;
  private monitor: RealTimeMonitor | null = null;

  private constructor() {}

  static getInstance(): IndexingServiceFactory {
    if (!IndexingServiceFactory.instance) {
      IndexingServiceFactory.instance = new IndexingServiceFactory();
    }
    return IndexingServiceFactory.instance;
  }

  /**
   * Initialize the indexing services
   */
  initialize(config?: {
    horizonUrl?: string;
    networkPassphrase?: string;
    monitoringConfig?: {
      pollInterval?: number;
      maxRetries?: number;
      retryDelay?: number;
    };
  }): void {
    try {
      // Create indexer
      this.indexer = new StellarIndexer(
        config?.horizonUrl || process.env.STELLAR_HORIZON_URL,
        config?.networkPassphrase || process.env.STELLAR_NETWORK_PASSPHRASE
      );

      // Create monitor
      this.monitor = new RealTimeMonitor(
        this.indexer,
        config?.monitoringConfig
      );

      // Set up event listeners
      this.setupEventListeners();

      logger.info("Indexing services initialized successfully");
    } catch (error) {
      logger.error("Failed to initialize indexing services:", error);
      throw error;
    }
  }

  /**
   * Get the indexer instance
   */
  getIndexer(): StellarIndexer {
    if (!this.indexer) {
      throw new Error("Indexer not initialized. Call initialize() first.");
    }
    return this.indexer;
  }

  /**
   * Get the monitor instance
   */
  getMonitor(): RealTimeMonitor {
    if (!this.monitor) {
      throw new Error("Monitor not initialized. Call initialize() first.");
    }
    return this.monitor;
  }

  /**
   * Set up event listeners for monitoring
   */
  private setupEventListeners(): void {
    if (!this.monitor) return;

    this.monitor.on("poolMetrics", (metrics) => {
      logger.debug(`Pool metrics updated for ${metrics.poolId}:`, {
        healthScore: metrics.healthScore,
        volume24h: metrics.volume24h,
        liquidityDepth: metrics.liquidityDepth,
      });
    });

    this.monitor.on("significantChange", (change) => {
      logger.info(`Significant change detected:`, change);
    });

    this.monitor.on("error", (error) => {
      logger.error("Monitor error:", error);
    });

    this.monitor.on("assetPairUpdate", (update) => {
      logger.debug(`Asset pair update:`, update);
    });
  }

  /**
   * Start monitoring services
   */
  startMonitoring(): void {
    if (!this.monitor) {
      throw new Error("Monitor not initialized. Call initialize() first.");
    }
    this.monitor.start();
  }

  /**
   * Stop monitoring services
   */
  stopMonitoring(): void {
    if (this.monitor) {
      this.monitor.stop();
    }
  }

  /**
   * Get service status
   */
  getStatus(): {
    indexer: boolean;
    monitor: boolean;
    monitorStatus?: any;
  } {
    return {
      indexer: this.indexer !== null,
      monitor: this.monitor !== null,
      monitorStatus: this.monitor?.getStatus(),
    };
  }
}
