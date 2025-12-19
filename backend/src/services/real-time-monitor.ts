import {
  StellarIndexer,
  AssetPair,
  TradeData,
  PoolLiquidityData,
} from "./stellar-indexer";
import { logger } from "../utils/logger";
import { EventEmitter } from "events";

export interface MonitoringConfig {
  pollInterval: number; // milliseconds
  maxRetries: number;
  retryDelay: number;
}

export interface PoolMetrics {
  poolId: string;
  liquidityDepth: string;
  volume24h: string;
  volatilityScore: number;
  avgSlippage: number;
  timestamp: string;
  healthScore: number;
}

export class RealTimeMonitor extends EventEmitter {
  private indexer: StellarIndexer;
  private config: MonitoringConfig;
  private monitoredPools: Set<string>;
  private monitoredAssetPairs: Set<string>;
  private isRunning: boolean;
  private intervalId: NodeJS.Timeout | null;

  constructor(indexer: StellarIndexer, config?: Partial<MonitoringConfig>) {
    super();
    this.indexer = indexer;
    this.config = {
      pollInterval: 60000, // 1 minute default
      maxRetries: 3,
      retryDelay: 5000,
      ...config,
    };
    this.monitoredPools = new Set();
    this.monitoredAssetPairs = new Set();
    this.isRunning = false;
    this.intervalId = null;
  }

  /**
   * Add a pool to monitoring
   */
  addPool(poolId: string): void {
    this.monitoredPools.add(poolId);
    logger.info(`Added pool ${poolId} to monitoring`);
  }

  /**
   * Remove a pool from monitoring
   */
  removePool(poolId: string): void {
    this.monitoredPools.delete(poolId);
    logger.info(`Removed pool ${poolId} from monitoring`);
  }

  /**
   * Add an asset pair to monitoring
   */
  addAssetPair(assetPair: AssetPair): void {
    const pairKey = `${assetPair.assetA.code}-${assetPair.assetB.code}`;
    this.monitoredAssetPairs.add(pairKey);
    logger.info(`Added asset pair ${pairKey} to monitoring`);
  }

  /**
   * Start real-time monitoring
   */
  start(): void {
    if (this.isRunning) {
      logger.warn("Monitor is already running");
      return;
    }

    this.isRunning = true;
    logger.info("Starting real-time monitoring");

    this.intervalId = setInterval(async () => {
      await this.performMonitoringCycle();
    }, this.config.pollInterval);

    // Perform initial monitoring cycle
    this.performMonitoringCycle();
  }

  /**
   * Stop real-time monitoring
   */
  stop(): void {
    if (!this.isRunning) {
      logger.warn("Monitor is not running");
      return;
    }

    this.isRunning = false;
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
    }

    logger.info("Stopped real-time monitoring");
  }

  /**
   * Perform a complete monitoring cycle
   */
  private async performMonitoringCycle(): Promise<void> {
    try {
      logger.debug("Starting monitoring cycle");

      // Monitor pools
      for (const poolId of this.monitoredPools) {
        await this.monitorPool(poolId);
      }

      // Monitor asset pairs
      for (const pairKey of this.monitoredAssetPairs) {
        await this.monitorAssetPair(pairKey);
      }

      logger.debug("Completed monitoring cycle");
    } catch (error) {
      logger.error("Error in monitoring cycle:", error);
      this.emit("error", error);
    }
  }

  /**
   * Monitor a specific pool
   */
  private async monitorPool(poolId: string): Promise<void> {
    try {
      const metrics = await this.calculatePoolMetrics(poolId);
      this.emit("poolMetrics", metrics);

      // Check for significant changes
      await this.checkForSignificantChanges(poolId, metrics);
    } catch (error) {
      logger.error(`Error monitoring pool ${poolId}:`, error);
      await this.retryWithBackoff(() => this.monitorPool(poolId));
    }
  }

  /**
   * Monitor a specific asset pair
   */
  private async monitorAssetPair(pairKey: string): Promise<void> {
    try {
      // Parse asset pair key back to AssetPair object
      // This is a simplified implementation - in production you'd store the full AssetPair objects
      const [assetACode, assetBCode] = pairKey.split("-");

      // For now, we'll emit a simple event
      this.emit("assetPairUpdate", {
        pairKey,
        timestamp: new Date().toISOString(),
      });
    } catch (error) {
      logger.error(`Error monitoring asset pair ${pairKey}:`, error);
    }
  }

  /**
   * Calculate comprehensive metrics for a pool
   */
  async calculatePoolMetrics(poolId: string): Promise<PoolMetrics> {
    try {
      // Get liquidity data
      const liquidityData = await this.indexer.getPoolLiquidity(poolId);

      // Get volume data
      const volumeData = await this.indexer.getPoolVolume(poolId, "24h");

      // Get recent trades for volatility calculation
      const recentTrades = await this.indexer.getRecentTrades(poolId, 100);

      // Calculate volatility from recent trades
      const volatility = await this.calculateTradeVolatility(recentTrades);

      // Calculate average slippage
      const avgSlippage = await this.calculateAverageSlippage(
        poolId,
        liquidityData
      );

      // Calculate health score using the formula from the design document
      const healthScore = this.calculateHealthScore({
        liquidityDepth:
          parseFloat(liquidityData.reserveA) +
          parseFloat(liquidityData.reserveB),
        volume24h: parseFloat(volumeData.volume24h),
        volatility,
        avgSlippage,
      });

      return {
        poolId,
        liquidityDepth: (
          parseFloat(liquidityData.reserveA) +
          parseFloat(liquidityData.reserveB)
        ).toString(),
        volume24h: volumeData.volume24h,
        volatilityScore: Math.round(volatility * 100), // Convert to basis points
        avgSlippage: Math.round(avgSlippage * 100), // Convert to basis points
        timestamp: new Date().toISOString(),
        healthScore: Math.round(healthScore),
      };
    } catch (error) {
      logger.error(`Error calculating pool metrics for ${poolId}:`, error);
      throw error;
    }
  }

  /**
   * Calculate volatility from trade data
   */
  private async calculateTradeVolatility(trades: TradeData[]): Promise<number> {
    if (trades.length < 2) return 0;

    const prices = trades
      .map((trade) => parseFloat(trade.price))
      .filter((price) => price > 0);
    if (prices.length < 2) return 0;

    // Calculate returns
    const returns: number[] = [];
    for (let i = 1; i < prices.length; i++) {
      const returnRate = (prices[i] - prices[i - 1]) / prices[i - 1];
      returns.push(returnRate);
    }

    if (returns.length === 0) return 0;

    // Calculate standard deviation
    const mean = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
    const variance =
      returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) /
      returns.length;

    return Math.sqrt(variance);
  }

  /**
   * Calculate average slippage for a pool
   */
  private async calculateAverageSlippage(
    poolId: string,
    liquidityData: PoolLiquidityData
  ): Promise<number> {
    try {
      // Estimate slippage based on liquidity depth
      // This is a simplified calculation - in production you'd use more sophisticated methods
      const totalLiquidity =
        parseFloat(liquidityData.reserveA) + parseFloat(liquidityData.reserveB);

      // Assume a standard trade size (1% of total liquidity) for slippage calculation
      const tradeSize = totalLiquidity * 0.01;

      // Simple slippage estimation based on liquidity
      // More liquidity = lower slippage
      const slippage = Math.min(1 / Math.sqrt(totalLiquidity / 1000), 0.1); // Max 10% slippage

      return slippage;
    } catch (error) {
      logger.error(`Error calculating average slippage for ${poolId}:`, error);
      return 0.05; // Default 5% slippage
    }
  }

  /**
   * Calculate health score using weighted formula from design document
   */
  private calculateHealthScore(metrics: {
    liquidityDepth: number;
    volume24h: number;
    volatility: number;
    avgSlippage: number;
  }): number {
    // Normalize metrics to 0-10000 scale
    const normalizedLiquidity =
      Math.min(metrics.liquidityDepth / 1000000, 1) * 10000; // Normalize to $1M
    const normalizedVolume = Math.min(metrics.volume24h / 100000, 1) * 10000; // Normalize to $100K
    const normalizedStability = Math.max(0, (1 - metrics.volatility) * 10000); // Lower volatility = higher score
    const normalizedEfficiency = Math.max(0, (1 - metrics.avgSlippage) * 10000); // Lower slippage = higher score

    // Apply weights from design document
    const liquidityWeight = 0.4; // 40%
    const volumeWeight = 0.3; // 30%
    const stabilityWeight = 0.2; // 20%
    const efficiencyWeight = 0.1; // 10%

    const healthScore =
      liquidityWeight * normalizedLiquidity +
      volumeWeight * normalizedVolume +
      stabilityWeight * normalizedStability +
      efficiencyWeight * normalizedEfficiency;

    return Math.min(10000, Math.max(0, healthScore));
  }

  /**
   * Check for significant changes in pool metrics
   */
  private async checkForSignificantChanges(
    poolId: string,
    currentMetrics: PoolMetrics
  ): Promise<void> {
    // This would compare with previous metrics and emit alerts for significant changes
    // For now, we'll emit all metrics as updates
    this.emit("significantChange", {
      poolId,
      type: "metrics_update",
      metrics: currentMetrics,
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Retry mechanism with exponential backoff
   */
  private async retryWithBackoff(
    operation: () => Promise<void>
  ): Promise<void> {
    let retries = 0;

    while (retries < this.config.maxRetries) {
      try {
        await operation();
        return;
      } catch (error) {
        retries++;
        if (retries >= this.config.maxRetries) {
          throw error;
        }

        const delay = this.config.retryDelay * Math.pow(2, retries - 1);
        logger.warn(
          `Retry ${retries}/${this.config.maxRetries} after ${delay}ms`
        );
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  /**
   * Get current monitoring status
   */
  getStatus(): {
    isRunning: boolean;
    monitoredPools: string[];
    monitoredAssetPairs: string[];
    config: MonitoringConfig;
  } {
    return {
      isRunning: this.isRunning,
      monitoredPools: Array.from(this.monitoredPools),
      monitoredAssetPairs: Array.from(this.monitoredAssetPairs),
      config: this.config,
    };
  }
}
