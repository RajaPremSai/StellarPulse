import { Asset, Horizon, SorobanRpc } from "stellar-sdk";
import { logger } from "../utils/logger";
import { CircuitBreaker, CircuitBreakerConfig } from "../utils/circuit-breaker";
import { RetryHandler, RetryConfigs } from "../utils/retry-handler";
import {
  GracefulDegradationManager,
  ServiceStatus,
} from "../utils/graceful-degradation";
import { SystemError, ErrorFactory } from "../utils/error-types";

export interface AssetPair {
  assetA: Asset;
  assetB: Asset;
}

export interface PoolLiquidityData {
  poolId: string;
  assetA: Asset;
  assetB: Asset;
  reserveA: string;
  reserveB: string;
  totalShares: string;
  lastModified: string;
}

export interface VolumeData {
  poolId: string;
  volume24h: string;
  tradeCount: number;
  timeframe: string;
}

export interface TradeData {
  id: string;
  poolId: string;
  timestamp: string;
  amountIn: string;
  amountOut: string;
  assetIn: Asset;
  assetOut: Asset;
  price: string;
}

export interface OrderBookData {
  bids: Array<{ price: string; amount: string }>;
  asks: Array<{ price: string; amount: string }>;
  spread: string;
  depth: string;
}

export interface PricePoint {
  timestamp: string;
  price: string;
  volume: string;
}

export class StellarIndexer {
  private server: Horizon.Server;
  private networkPassphrase: string;
  private circuitBreaker: CircuitBreaker;
  private retryHandler: RetryHandler;
  private degradationManager: GracefulDegradationManager;
  private healthCheckInterval: NodeJS.Timeout | null = null;

  constructor(horizonUrl?: string, networkPassphrase?: string) {
    this.server = new Horizon.Server(
      horizonUrl || "https://horizon-testnet.stellar.org"
    );
    this.networkPassphrase =
      networkPassphrase || "Test SDF Network ; September 2015";

    // Initialize circuit breaker
    const circuitConfig: CircuitBreakerConfig = {
      failureThreshold: 5,
      recoveryTimeout: 30000, // 30 seconds
      monitoringPeriod: 60000, // 1 minute
      successThreshold: 3,
      timeout: 10000, // 10 seconds
    };
    this.circuitBreaker = new CircuitBreaker("stellar_indexer", circuitConfig);

    // Initialize retry handler
    this.retryHandler = new RetryHandler(
      "stellar_indexer",
      RetryConfigs.NETWORK
    );

    // Initialize graceful degradation
    this.degradationManager = new GracefulDegradationManager({
      enableCache: true,
      cacheMaxAge: 300000, // 5 minutes
      enableStaleData: true,
      staleDataMaxAge: 1800000, // 30 minutes
      enableMockData: true,
      enablePartialResponses: true,
    });

    // Register circuit breaker with degradation manager
    this.degradationManager.registerCircuitBreaker(
      "stellar_indexer",
      this.circuitBreaker
    );

    // Start health monitoring
    this.startHealthMonitoring();
  }

  /**
   * Get liquidity data for an AMM pool
   */
  async getPoolLiquidity(poolId: string): Promise<PoolLiquidityData> {
    const cacheKey = `pool_liquidity_${poolId}`;

    return await this.degradationManager.executeWithFallback(
      "stellar_indexer",
      () =>
        this.circuitBreaker.execute(() =>
          this.retryHandler.execute(async () => {
            logger.info(`Fetching pool liquidity for pool: ${poolId}`);

            // Get liquidity pool details from Horizon
            const poolResponse = await this.server
              .liquidityPools()
              .liquidityPoolId(poolId)
              .call();

            const parseAsset = (assetString: string) => {
              if (assetString === "native") {
                return Asset.native();
              }
              const parts = assetString.split(":");
              if (parts.length >= 2) {
                return new Asset(parts[0], parts[1]);
              }
              // Fallback for malformed asset strings
              return Asset.native();
            };

            const assetA = parseAsset(poolResponse.reserves[0].asset);
            const assetB = parseAsset(poolResponse.reserves[1].asset);

            const result: PoolLiquidityData = {
              poolId,
              assetA,
              assetB,
              reserveA: poolResponse.reserves[0].amount,
              reserveB: poolResponse.reserves[1].amount,
              totalShares: poolResponse.total_shares,
              lastModified: new Date().toISOString(),
            };

            return result;
          })
        ),
      {
        cacheKey,
        allowStale: true,
        mockData: this.createMockPoolLiquidity(poolId),
      }
    );
  }

  /**
   * Get trading volume data for a pool over specified timeframe
   */
  async getPoolVolume(
    poolId: string,
    timeframe: string = "24h"
  ): Promise<VolumeData> {
    const cacheKey = `pool_volume_${poolId}_${timeframe}`;

    return await this.degradationManager.executeWithFallback(
      "stellar_indexer",
      () =>
        this.circuitBreaker.execute(() =>
          this.retryHandler.execute(async () => {
            logger.info(
              `Fetching pool volume for pool: ${poolId}, timeframe: ${timeframe}`
            );

            const now = new Date();
            const startTime = new Date(
              now.getTime() - this.parseTimeframe(timeframe)
            );

            // Get operations for the liquidity pool
            const operations = await this.server
              .operations()
              .forLiquidityPool(poolId)
              .order("desc")
              .limit(200)
              .call();

            let totalVolume = 0;
            let tradeCount = 0;

            for (const operation of operations.records) {
              const opTime = new Date(operation.created_at);
              if (opTime >= startTime) {
                // Only count path_payment and manage_sell/buy_offer operations as trades
                const opType = operation.type as string;
                if (
                  opType === "path_payment_strict_receive" ||
                  opType === "path_payment_strict_send" ||
                  opType === "manage_sell_offer" ||
                  opType === "manage_buy_offer"
                ) {
                  const amount = parseFloat((operation as any).amount || "0");
                  totalVolume += amount;
                  tradeCount++;
                }
              }
            }

            return {
              poolId,
              volume24h: totalVolume.toString(),
              tradeCount,
              timeframe,
            };
          })
        ),
      {
        cacheKey,
        allowStale: true,
        mockData: this.createMockVolumeData(poolId, timeframe),
      }
    );
  }

  /**
   * Get recent trades for a pool
   */
  async getRecentTrades(
    poolId: string,
    limit: number = 50
  ): Promise<TradeData[]> {
    try {
      logger.info(
        `Fetching recent trades for pool: ${poolId}, limit: ${limit}`
      );

      const operations = await this.server
        .operations()
        .forLiquidityPool(poolId)
        .order("desc")
        .limit(limit)
        .call();

      const trades: TradeData[] = [];

      for (const operation of operations.records) {
        if (
          operation.type === "path_payment_strict_receive" ||
          operation.type === "path_payment_strict_send"
        ) {
          const pathPayment = operation as any;
          const assetIn =
            pathPayment.source_asset_type === "native"
              ? Asset.native()
              : new Asset(
                  pathPayment.source_asset_code,
                  pathPayment.source_asset_issuer
                );

          const assetOut =
            pathPayment.asset_type === "native"
              ? Asset.native()
              : new Asset(pathPayment.asset_code, pathPayment.asset_issuer);

          const amountIn = pathPayment.source_amount || "0";
          const amountOut = pathPayment.amount || "0";
          const price = parseFloat(amountOut) / parseFloat(amountIn);

          trades.push({
            id: operation.id,
            poolId,
            timestamp: operation.created_at,
            amountIn,
            amountOut,
            assetIn,
            assetOut,
            price: price.toString(),
          });
        }
      }

      return trades;
    } catch (error) {
      logger.error(`Error fetching recent trades for ${poolId}:`, error);
      throw new Error(`Failed to fetch recent trades: ${error}`);
    }
  }

  private parseTimeframe(timeframe: string): number {
    const unit = timeframe.slice(-1);
    const value = parseInt(timeframe.slice(0, -1));

    switch (unit) {
      case "h":
        return value * 60 * 60 * 1000;
      case "d":
        return value * 24 * 60 * 60 * 1000;
      case "w":
        return value * 7 * 24 * 60 * 60 * 1000;
      default:
        return 24 * 60 * 60 * 1000; // Default to 24 hours
    }
  }

  /**
   * Get order book depth for an asset pair on the DEX
   */
  async getOrderBookDepth(assetPair: AssetPair): Promise<OrderBookData> {
    try {
      const assetACode = assetPair.assetA?.isNative()
        ? "XLM"
        : assetPair.assetA?.code || "UNKNOWN";
      const assetBCode = assetPair.assetB?.isNative()
        ? "XLM"
        : assetPair.assetB?.code || "UNKNOWN";
      logger.info(
        `Fetching order book for asset pair: ${assetACode}-${assetBCode}`
      );

      const orderBook = await this.server
        .orderbook(assetPair.assetA, assetPair.assetB)
        .limit(200)
        .call();

      const bids = orderBook.bids.map((bid) => ({
        price: bid.price,
        amount: bid.amount,
      }));

      const asks = orderBook.asks.map((ask) => ({
        price: ask.price,
        amount: ask.amount,
      }));

      // Calculate spread
      const bestBid = bids.length > 0 ? parseFloat(bids[0].price) : 0;
      const bestAsk = asks.length > 0 ? parseFloat(asks[0].price) : 0;
      const spread =
        bestAsk > 0 && bestBid > 0
          ? (((bestAsk - bestBid) / bestAsk) * 100).toString()
          : "0";

      // Calculate total depth (sum of all bid and ask amounts)
      const bidDepth = bids.reduce(
        (sum, bid) => sum + parseFloat(bid.amount),
        0
      );
      const askDepth = asks.reduce(
        (sum, ask) => sum + parseFloat(ask.amount),
        0
      );
      const totalDepth = (bidDepth + askDepth).toString();

      return {
        bids,
        asks,
        spread,
        depth: totalDepth,
      };
    } catch (error) {
      logger.error(`Error fetching order book for asset pair:`, error);
      throw new Error(`Failed to fetch order book: ${error}`);
    }
  }

  /**
   * Calculate slippage for a trade of given size
   */
  async calculateSlippage(
    assetPair: AssetPair,
    tradeSize: number
  ): Promise<number> {
    try {
      logger.info(`Calculating slippage for trade size: ${tradeSize}`);

      const orderBook = await this.getOrderBookDepth(assetPair);

      // For buy orders, we consume asks (selling side)
      // For sell orders, we consume bids (buying side)
      // We'll calculate for a buy order (consuming asks)

      let remainingSize = tradeSize;
      let totalCost = 0;
      let weightedAveragePrice = 0;

      for (const ask of orderBook.asks) {
        const askAmount = parseFloat(ask.amount);
        const askPrice = parseFloat(ask.price);

        if (remainingSize <= 0) break;

        const consumedAmount = Math.min(remainingSize, askAmount);
        totalCost += consumedAmount * askPrice;
        remainingSize -= consumedAmount;
      }

      if (remainingSize > 0) {
        // Not enough liquidity to fill the order
        return 100; // 100% slippage indicates insufficient liquidity
      }

      weightedAveragePrice = totalCost / tradeSize;

      // Compare with best ask price to calculate slippage
      const bestAskPrice =
        orderBook.asks.length > 0 ? parseFloat(orderBook.asks[0].price) : 0;

      if (bestAskPrice === 0) return 100;

      const slippage =
        ((weightedAveragePrice - bestAskPrice) / bestAskPrice) * 100;
      return Math.max(0, slippage);
    } catch (error) {
      logger.error(`Error calculating slippage:`, error);
      throw new Error(`Failed to calculate slippage: ${error}`);
    }
  }

  /**
   * Get price history for an asset pair
   */
  async getPriceHistory(
    assetPair: AssetPair,
    timeframe: string = "24h"
  ): Promise<PricePoint[]> {
    try {
      const assetACode = assetPair.assetA?.isNative()
        ? "XLM"
        : assetPair.assetA?.code || "UNKNOWN";
      const assetBCode = assetPair.assetB?.isNative()
        ? "XLM"
        : assetPair.assetB?.code || "UNKNOWN";
      logger.info(
        `Fetching price history for asset pair: ${assetACode}-${assetBCode}`
      );

      const now = new Date();
      const startTime = new Date(
        now.getTime() - this.parseTimeframe(timeframe)
      );

      // Get trade aggregations (OHLC data) from Horizon
      const trades = await this.server
        .tradeAggregation(
          assetPair.assetA,
          assetPair.assetB,
          startTime.getTime(),
          now.getTime(),
          3600000,
          0
        ) // 1 hour resolution
        .limit(200)
        .order("desc")
        .call();

      const priceHistory: PricePoint[] = [];

      for (const trade of trades.records) {
        priceHistory.push({
          timestamp: new Date(
            parseInt(trade.timestamp.toString())
          ).toISOString(),
          price: trade.close, // Use closing price
          volume: trade.base_volume,
        });
      }

      return priceHistory.reverse(); // Return in chronological order
    } catch (error) {
      logger.error(`Error fetching price history:`, error);
      throw new Error(`Failed to fetch price history: ${error}`);
    }
  }

  /**
   * Calculate volatility from price history
   */
  async calculateVolatility(priceHistory: PricePoint[]): Promise<number> {
    try {
      if (priceHistory.length < 2) {
        return 0;
      }

      // Calculate returns (price changes)
      const returns: number[] = [];
      for (let i = 1; i < priceHistory.length; i++) {
        const currentPrice = parseFloat(priceHistory[i].price);
        const previousPrice = parseFloat(priceHistory[i - 1].price);

        if (previousPrice > 0) {
          const returnRate = (currentPrice - previousPrice) / previousPrice;
          returns.push(returnRate);
        }
      }

      if (returns.length === 0) {
        return 0;
      }

      // Calculate mean return
      const meanReturn =
        returns.reduce((sum, ret) => sum + ret, 0) / returns.length;

      // Calculate variance
      const variance =
        returns.reduce((sum, ret) => {
          const diff = ret - meanReturn;
          return sum + diff * diff;
        }, 0) / returns.length;

      // Standard deviation (volatility)
      const volatility = Math.sqrt(variance);

      // Convert to percentage and annualize (assuming hourly data)
      const annualizedVolatility = volatility * Math.sqrt(24 * 365) * 100;

      return annualizedVolatility;
    } catch (error) {
      logger.error(`Error calculating volatility:`, error);
      throw new Error(`Failed to calculate volatility: ${error}`);
    }
  }

  /**
   * Start health monitoring for the service
   */
  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.performHealthCheck();
      } catch (error) {
        logger.error("Health check failed:", error);
      }
    }, 30000); // Check every 30 seconds
  }

  /**
   * Perform health check on Horizon server
   */
  private async performHealthCheck(): Promise<void> {
    const startTime = Date.now();

    try {
      // Simple health check - get ledger info
      await this.server.ledgers().limit(1).call();

      const responseTime = Date.now() - startTime;
      this.degradationManager.updateServiceHealth(
        "stellar_indexer",
        ServiceStatus.HEALTHY,
        responseTime
      );

      logger.debug("Stellar indexer health check passed", { responseTime });
    } catch (error) {
      const responseTime = Date.now() - startTime;
      this.degradationManager.updateServiceHealth(
        "stellar_indexer",
        ServiceStatus.UNAVAILABLE,
        responseTime,
        error as Error
      );

      logger.warn("Stellar indexer health check failed", {
        responseTime,
        error: (error as Error).message,
      });
    }
  }

  /**
   * Create mock pool liquidity data for fallback
   */
  private createMockPoolLiquidity(poolId: string): PoolLiquidityData {
    return {
      poolId,
      assetA: Asset.native(),
      assetB: new Asset(
        "USDC",
        "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
      ),
      reserveA: "1000000",
      reserveB: "1000000",
      totalShares: "1000000",
      lastModified: new Date().toISOString(),
    };
  }

  /**
   * Create mock volume data for fallback
   */
  private createMockVolumeData(poolId: string, timeframe: string): VolumeData {
    return {
      poolId,
      volume24h: "100000",
      tradeCount: 50,
      timeframe,
    };
  }

  /**
   * Get service health status
   */
  getHealthStatus(): {
    circuitBreaker: any;
    retryStats: any;
    systemHealth: any;
  } {
    return {
      circuitBreaker: this.circuitBreaker.getStats(),
      retryStats: this.retryHandler.getStats(),
      systemHealth: this.degradationManager.getSystemHealth(),
    };
  }

  /**
   * Force circuit breaker state for testing
   */
  forceCircuitBreakerState(state: "open" | "closed"): void {
    if (state === "open") {
      this.circuitBreaker.forceOpen();
    } else {
      this.circuitBreaker.forceClose();
    }
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.degradationManager.clearCache();
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }
  }
}
