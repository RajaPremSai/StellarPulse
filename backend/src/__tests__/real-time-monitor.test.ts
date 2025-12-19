import { RealTimeMonitor, PoolMetrics } from "../services/real-time-monitor";
import {
  StellarIndexer,
  AssetPair,
  PoolLiquidityData,
  VolumeData,
  TradeData,
} from "../services/stellar-indexer";
import { Asset } from "stellar-sdk";

// Mock the StellarIndexer
jest.mock("../services/stellar-indexer");

describe("RealTimeMonitor", () => {
  let monitor: RealTimeMonitor;
  let mockIndexer: jest.Mocked<StellarIndexer>;

  beforeEach(() => {
    jest.clearAllMocks();

    // Create mock indexer
    mockIndexer = {
      getPoolLiquidity: jest.fn(),
      getPoolVolume: jest.fn(),
      getRecentTrades: jest.fn(),
      getOrderBookDepth: jest.fn(),
      calculateSlippage: jest.fn(),
      getPriceHistory: jest.fn(),
      calculateVolatility: jest.fn(),
    } as any;

    monitor = new RealTimeMonitor(mockIndexer, {
      pollInterval: 1000, // 1 second for testing
      maxRetries: 2,
      retryDelay: 100,
    });
  });

  afterEach(() => {
    monitor.stop();
  });

  describe("Pool Management", () => {
    it("should add and remove pools from monitoring", () => {
      const poolId = "test-pool-1";

      monitor.addPool(poolId);
      let status = monitor.getStatus();
      expect(status.monitoredPools).toContain(poolId);

      monitor.removePool(poolId);
      status = monitor.getStatus();
      expect(status.monitoredPools).not.toContain(poolId);
    });

    it("should add and remove asset pairs from monitoring", () => {
      const assetPair: AssetPair = {
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
      };

      monitor.addAssetPair(assetPair);
      const status = monitor.getStatus();
      expect(status.monitoredAssetPairs).toContain("XLM-USDC");
    });
  });

  describe("Monitoring Lifecycle", () => {
    it("should start and stop monitoring", () => {
      expect(monitor.getStatus().isRunning).toBe(false);

      monitor.start();
      expect(monitor.getStatus().isRunning).toBe(true);

      monitor.stop();
      expect(monitor.getStatus().isRunning).toBe(false);
    });

    it("should not start if already running", () => {
      monitor.start();
      const consoleSpy = jest.spyOn(console, "warn").mockImplementation();

      monitor.start(); // Should warn about already running

      consoleSpy.mockRestore();
    });
  });

  describe("Pool Metrics Calculation", () => {
    it("should calculate comprehensive pool metrics", async () => {
      const poolId = "test-pool-1";

      // Mock data
      const mockLiquidityData: PoolLiquidityData = {
        poolId,
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
        reserveA: "1000000",
        reserveB: "500000",
        totalShares: "707106",
        lastModified: "2023-12-01T10:00:00Z",
      };

      const mockVolumeData: VolumeData = {
        poolId,
        volume24h: "100000",
        tradeCount: 50,
        timeframe: "24h",
      };

      const mockTradeData: TradeData[] = [
        {
          id: "trade-1",
          poolId,
          timestamp: "2023-12-01T10:00:00Z",
          amountIn: "1000",
          amountOut: "950",
          assetIn: Asset.native(),
          assetOut: new Asset(
            "USDC",
            "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
          ),
          price: "0.95",
        },
        {
          id: "trade-2",
          poolId,
          timestamp: "2023-12-01T10:30:00Z",
          amountIn: "2000",
          amountOut: "1920",
          assetIn: Asset.native(),
          assetOut: new Asset(
            "USDC",
            "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
          ),
          price: "0.96",
        },
      ];

      mockIndexer.getPoolLiquidity.mockResolvedValue(mockLiquidityData);
      mockIndexer.getPoolVolume.mockResolvedValue(mockVolumeData);
      mockIndexer.getRecentTrades.mockResolvedValue(mockTradeData);

      const metrics = await monitor.calculatePoolMetrics(poolId);

      expect(metrics).toEqual({
        poolId,
        liquidityDepth: "1500000", // 1000000 + 500000
        volume24h: "100000",
        volatilityScore: expect.any(Number),
        avgSlippage: expect.any(Number),
        timestamp: expect.any(String),
        healthScore: expect.any(Number),
      });

      expect(mockIndexer.getPoolLiquidity).toHaveBeenCalledWith(poolId);
      expect(mockIndexer.getPoolVolume).toHaveBeenCalledWith(poolId, "24h");
      expect(mockIndexer.getRecentTrades).toHaveBeenCalledWith(poolId, 100);
    });

    it("should handle errors in metrics calculation", async () => {
      const poolId = "test-pool-1";

      mockIndexer.getPoolLiquidity.mockRejectedValue(
        new Error("Network error")
      );

      await expect(monitor.calculatePoolMetrics(poolId)).rejects.toThrow(
        "Network error"
      );
    });
  });

  describe("Health Score Calculation", () => {
    it("should calculate health score with proper weights", async () => {
      const poolId = "test-pool-1";

      // Set up mocks for a high-quality pool
      const mockLiquidityData: PoolLiquidityData = {
        poolId,
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
        reserveA: "10000000", // High liquidity
        reserveB: "5000000",
        totalShares: "7071067",
        lastModified: "2023-12-01T10:00:00Z",
      };

      const mockVolumeData: VolumeData = {
        poolId,
        volume24h: "1000000", // High volume
        tradeCount: 100,
        timeframe: "24h",
      };

      const mockTradeData: TradeData[] = [
        {
          id: "trade-1",
          poolId,
          timestamp: "2023-12-01T10:00:00Z",
          amountIn: "1000",
          amountOut: "999", // Low volatility
          assetIn: Asset.native(),
          assetOut: new Asset(
            "USDC",
            "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
          ),
          price: "0.999",
        },
      ];

      mockIndexer.getPoolLiquidity.mockResolvedValue(mockLiquidityData);
      mockIndexer.getPoolVolume.mockResolvedValue(mockVolumeData);
      mockIndexer.getRecentTrades.mockResolvedValue(mockTradeData);

      const metrics = await monitor.calculatePoolMetrics(poolId);

      // High-quality pool should have a high health score
      expect(metrics.healthScore).toBeGreaterThan(5000); // > 50%
      expect(metrics.healthScore).toBeLessThanOrEqual(10000); // <= 100%
    });
  });

  describe("Event Emission", () => {
    it("should emit poolMetrics events", (done) => {
      const poolId = "test-pool-1";

      const mockLiquidityData: PoolLiquidityData = {
        poolId,
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
        reserveA: "1000000",
        reserveB: "500000",
        totalShares: "707106",
        lastModified: "2023-12-01T10:00:00Z",
      };

      const mockVolumeData: VolumeData = {
        poolId,
        volume24h: "100000",
        tradeCount: 50,
        timeframe: "24h",
      };

      mockIndexer.getPoolLiquidity.mockResolvedValue(mockLiquidityData);
      mockIndexer.getPoolVolume.mockResolvedValue(mockVolumeData);
      mockIndexer.getRecentTrades.mockResolvedValue([]);

      monitor.on("poolMetrics", (metrics: PoolMetrics) => {
        expect(metrics.poolId).toBe(poolId);
        expect(metrics.liquidityDepth).toBe("1500000");
        done();
      });

      monitor.addPool(poolId);

      // Manually trigger monitoring cycle for testing
      (monitor as any).monitorPool(poolId);
    });

    it("should emit error events on failures", (done) => {
      const poolId = "test-pool-1";

      mockIndexer.getPoolLiquidity.mockRejectedValue(new Error("Test error"));

      monitor.on("error", (error: Error) => {
        expect(error.message).toContain("Test error");
        done();
      });

      monitor.addPool(poolId);
      monitor.start();
    });
  });

  describe("Volatility Calculation", () => {
    it("should calculate volatility from trade data", async () => {
      const trades: TradeData[] = [
        {
          id: "1",
          poolId: "test",
          timestamp: "2023-12-01T10:00:00Z",
          amountIn: "1000",
          amountOut: "1000",
          assetIn: Asset.native(),
          assetOut: new Asset("USDC", "TEST"),
          price: "1.00",
        },
        {
          id: "2",
          poolId: "test",
          timestamp: "2023-12-01T10:01:00Z",
          amountIn: "1000",
          amountOut: "1020",
          assetIn: Asset.native(),
          assetOut: new Asset("USDC", "TEST"),
          price: "1.02",
        },
        {
          id: "3",
          poolId: "test",
          timestamp: "2023-12-01T10:02:00Z",
          amountIn: "1000",
          amountOut: "980",
          assetIn: Asset.native(),
          assetOut: new Asset("USDC", "TEST"),
          price: "0.98",
        },
      ];

      const volatility = await (monitor as any).calculateTradeVolatility(
        trades
      );

      expect(typeof volatility).toBe("number");
      expect(volatility).toBeGreaterThanOrEqual(0);
    });

    it("should return 0 for insufficient trade data", async () => {
      const trades: TradeData[] = [
        {
          id: "1",
          poolId: "test",
          timestamp: "2023-12-01T10:00:00Z",
          amountIn: "1000",
          amountOut: "1000",
          assetIn: Asset.native(),
          assetOut: new Asset("USDC", "TEST"),
          price: "1.00",
        },
      ];

      const volatility = await (monitor as any).calculateTradeVolatility(
        trades
      );

      expect(volatility).toBe(0);
    });
  });

  describe("Status Reporting", () => {
    it("should return correct status information", () => {
      const poolId = "test-pool-1";
      const assetPair: AssetPair = {
        assetA: Asset.native(),
        assetB: new Asset("USDC", "TEST"),
      };

      monitor.addPool(poolId);
      monitor.addAssetPair(assetPair);

      const status = monitor.getStatus();

      expect(status).toEqual({
        isRunning: false,
        monitoredPools: [poolId],
        monitoredAssetPairs: ["XLM-USDC"],
        config: {
          pollInterval: 1000,
          maxRetries: 2,
          retryDelay: 100,
        },
      });
    });
  });
});
