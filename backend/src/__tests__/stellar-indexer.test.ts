import { StellarIndexer, AssetPair } from "../services/stellar-indexer";
import { Asset, Horizon } from "stellar-sdk";

// Mock stellar-sdk
jest.mock("stellar-sdk");

describe("StellarIndexer", () => {
  let indexer: StellarIndexer;
  let mockServer: jest.Mocked<Horizon.Server>;

  beforeEach(() => {
    // Reset mocks
    jest.clearAllMocks();

    // Create mock server
    mockServer = {
      liquidityPools: jest.fn(),
      operations: jest.fn(),
      orderbook: jest.fn(),
      tradeAggregation: jest.fn(),
    } as any;

    // Mock Server constructor
    (
      Horizon.Server as jest.MockedClass<typeof Horizon.Server>
    ).mockImplementation(() => mockServer);

    indexer = new StellarIndexer();
  });

  describe("getPoolLiquidity", () => {
    it("should fetch pool liquidity data successfully", async () => {
      const mockPoolData = {
        reserves: [
          { asset: "native", amount: "1000000" },
          {
            asset:
              "USDC:GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS",
            amount: "500000",
          },
        ],
        total_shares: "707106",
        last_modified_time: "2023-12-01T10:00:00Z",
      };

      const mockLiquidityPoolsCall = {
        liquidityPoolId: jest.fn().mockReturnThis(),
        call: jest.fn().mockResolvedValue(mockPoolData),
      };

      mockServer.liquidityPools.mockReturnValue(mockLiquidityPoolsCall as any);

      const result = await indexer.getPoolLiquidity("test-pool-id");

      expect(result).toEqual({
        poolId: "test-pool-id",
        assetA: expect.any(Asset),
        assetB: expect.any(Asset),
        reserveA: "1000000",
        reserveB: "500000",
        totalShares: "707106",
        lastModified: "2023-12-01T10:00:00Z",
      });

      expect(mockServer.liquidityPools).toHaveBeenCalled();
      expect(mockLiquidityPoolsCall.liquidityPoolId).toHaveBeenCalledWith(
        "test-pool-id"
      );
    });

    it("should handle errors when fetching pool liquidity", async () => {
      const mockLiquidityPoolsCall = {
        liquidityPoolId: jest.fn().mockReturnThis(),
        call: jest.fn().mockRejectedValue(new Error("Network error")),
      };

      mockServer.liquidityPools.mockReturnValue(mockLiquidityPoolsCall as any);

      await expect(indexer.getPoolLiquidity("test-pool-id")).rejects.toThrow(
        "Failed to fetch pool liquidity"
      );
    });
  });

  describe("getPoolVolume", () => {
    it("should calculate 24h volume correctly", async () => {
      const mockOperations = {
        records: [
          {
            id: "1",
            type: "path_payment_strict_receive",
            created_at: new Date().toISOString(),
            amount: "1000",
          },
          {
            id: "2",
            type: "manage_sell_offer",
            created_at: new Date().toISOString(),
            amount: "500",
          },
          {
            id: "3",
            type: "create_account", // Should be ignored
            created_at: new Date().toISOString(),
            amount: "100",
          },
        ],
      };

      const mockOperationsCall = {
        forLiquidityPool: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        call: jest.fn().mockResolvedValue(mockOperations),
      };

      mockServer.operations.mockReturnValue(mockOperationsCall as any);

      const result = await indexer.getPoolVolume("test-pool-id", "24h");

      expect(result).toEqual({
        poolId: "test-pool-id",
        volume24h: "1500", // 1000 + 500, ignoring create_account
        tradeCount: 2,
        timeframe: "24h",
      });
    });

    it("should handle empty operations", async () => {
      const mockOperations = { records: [] };

      const mockOperationsCall = {
        forLiquidityPool: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        call: jest.fn().mockResolvedValue(mockOperations),
      };

      mockServer.operations.mockReturnValue(mockOperationsCall as any);

      const result = await indexer.getPoolVolume("test-pool-id");

      expect(result).toEqual({
        poolId: "test-pool-id",
        volume24h: "0",
        tradeCount: 0,
        timeframe: "24h",
      });
    });
  });

  describe("getRecentTrades", () => {
    it("should fetch and format recent trades", async () => {
      const mockOperations = {
        records: [
          {
            id: "trade-1",
            type: "path_payment_strict_receive",
            created_at: "2023-12-01T10:00:00Z",
            source_amount: "1000",
            amount: "950",
            source_asset_type: "native",
            asset_type: "credit_alphanum4",
            asset_code: "USDC",
            asset_issuer:
              "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS",
          },
        ],
      };

      const mockOperationsCall = {
        forLiquidityPool: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        limit: jest.fn().mockReturnThis(),
        call: jest.fn().mockResolvedValue(mockOperations),
      };

      mockServer.operations.mockReturnValue(mockOperationsCall as any);

      const result = await indexer.getRecentTrades("test-pool-id", 50);

      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        id: "trade-1",
        poolId: "test-pool-id",
        timestamp: "2023-12-01T10:00:00Z",
        amountIn: "1000",
        amountOut: "950",
        assetIn: expect.any(Asset),
        assetOut: expect.any(Asset),
        price: "0.95", // 950/1000
      });
    });
  });

  describe("getOrderBookDepth", () => {
    it("should fetch and format order book data", async () => {
      const mockOrderBook = {
        bids: [
          { price: "0.95", amount: "1000" },
          { price: "0.94", amount: "2000" },
        ],
        asks: [
          { price: "0.96", amount: "1500" },
          { price: "0.97", amount: "2500" },
        ],
      };

      const mockOrderBookCall = {
        limit: jest.fn().mockReturnThis(),
        call: jest.fn().mockResolvedValue(mockOrderBook),
      };

      mockServer.orderbook.mockReturnValue(mockOrderBookCall as any);

      const assetPair: AssetPair = {
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
      };

      const result = await indexer.getOrderBookDepth(assetPair);

      expect(result).toEqual({
        bids: [
          { price: "0.95", amount: "1000" },
          { price: "0.94", amount: "2000" },
        ],
        asks: [
          { price: "0.96", amount: "1500" },
          { price: "0.97", amount: "2500" },
        ],
        spread: "1.0416666666666667", // ((0.96 - 0.95) / 0.96) * 100
        depth: "7000", // 1000 + 2000 + 1500 + 2500
      });
    });
  });

  describe("calculateSlippage", () => {
    it("should calculate slippage for a given trade size", async () => {
      const mockOrderBook = {
        bids: [{ price: "0.95", amount: "1000" }],
        asks: [
          { price: "0.96", amount: "500" },
          { price: "0.97", amount: "1000" },
        ],
        spread: "1.04",
        depth: "2500",
      };

      // Mock the getOrderBookDepth method
      jest.spyOn(indexer, "getOrderBookDepth").mockResolvedValue(mockOrderBook);

      const assetPair: AssetPair = {
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
      };

      // Trade size of 800 should consume 500 at 0.96 and 300 at 0.97
      // Weighted average price = (500 * 0.96 + 300 * 0.97) / 800 = 0.9625
      // Slippage = (0.9625 - 0.96) / 0.96 * 100 = 0.26%
      const result = await indexer.calculateSlippage(assetPair, 800);

      expect(result).toBeCloseTo(0.26, 2);
    });

    it("should return 100% slippage for insufficient liquidity", async () => {
      const mockOrderBook = {
        bids: [],
        asks: [{ price: "0.96", amount: "100" }],
        spread: "0",
        depth: "100",
      };

      jest.spyOn(indexer, "getOrderBookDepth").mockResolvedValue(mockOrderBook);

      const assetPair: AssetPair = {
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
      };

      const result = await indexer.calculateSlippage(assetPair, 1000);

      expect(result).toBe(100);
    });
  });

  describe("getPriceHistory", () => {
    it("should fetch and format price history", async () => {
      const mockTrades = {
        records: [
          {
            timestamp: "1701432000000", // 2023-12-01 10:00:00
            close: "0.95",
            base_volume: "1000",
          },
          {
            timestamp: "1701435600000", // 2023-12-01 11:00:00
            close: "0.96",
            base_volume: "1200",
          },
        ],
      };

      const mockTradeAggregationCall = {
        limit: jest.fn().mockReturnThis(),
        order: jest.fn().mockReturnThis(),
        call: jest.fn().mockResolvedValue(mockTrades),
      };

      mockServer.tradeAggregation.mockReturnValue(
        mockTradeAggregationCall as any
      );

      const assetPair: AssetPair = {
        assetA: Asset.native(),
        assetB: new Asset(
          "USDC",
          "GCKFBEIYTKP5RDBQXEP6FIR5AO4CCETOBOLV7GR5GDGEQRQY5SXREQZS"
        ),
      };

      const result = await indexer.getPriceHistory(assetPair, "24h");

      expect(result).toHaveLength(2);
      expect(result[0]).toEqual({
        timestamp: "2023-12-01T10:00:00.000Z",
        price: "0.95",
        volume: "1000",
      });
      expect(result[1]).toEqual({
        timestamp: "2023-12-01T11:00:00.000Z",
        price: "0.96",
        volume: "1200",
      });
    });
  });

  describe("calculateVolatility", () => {
    it("should calculate volatility from price history", async () => {
      const priceHistory = [
        { timestamp: "2023-12-01T10:00:00Z", price: "1.00", volume: "1000" },
        { timestamp: "2023-12-01T11:00:00Z", price: "1.02", volume: "1100" },
        { timestamp: "2023-12-01T12:00:00Z", price: "0.98", volume: "900" },
        { timestamp: "2023-12-01T13:00:00Z", price: "1.01", volume: "1050" },
      ];

      const result = await indexer.calculateVolatility(priceHistory);

      // Should return a positive volatility value
      expect(result).toBeGreaterThan(0);
      expect(typeof result).toBe("number");
    });

    it("should return 0 for insufficient price data", async () => {
      const priceHistory = [
        { timestamp: "2023-12-01T10:00:00Z", price: "1.00", volume: "1000" },
      ];

      const result = await indexer.calculateVolatility(priceHistory);

      expect(result).toBe(0);
    });

    it("should handle empty price history", async () => {
      const result = await indexer.calculateVolatility([]);

      expect(result).toBe(0);
    });
  });
});
