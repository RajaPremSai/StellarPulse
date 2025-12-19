import { IndexingServiceFactory } from "../services/index";
import { Asset } from "stellar-sdk";

describe("Stellar Indexing Service Integration", () => {
  let factory: IndexingServiceFactory;

  beforeAll(() => {
    factory = IndexingServiceFactory.getInstance();
    factory.initialize({
      horizonUrl: "https://horizon-testnet.stellar.org",
      networkPassphrase: "Test SDF Network ; September 2015",
    });
  });

  afterAll(() => {
    factory.stopMonitoring();
  });

  it("should initialize indexing services successfully", () => {
    const status = factory.getStatus();
    expect(status.indexer).toBe(true);
    expect(status.monitor).toBe(true);
  });

  it("should provide access to indexer and monitor", () => {
    const indexer = factory.getIndexer();
    const monitor = factory.getMonitor();

    expect(indexer).toBeDefined();
    expect(monitor).toBeDefined();
  });

  it("should handle monitoring lifecycle", () => {
    const monitor = factory.getMonitor();

    // Add a test pool
    monitor.addPool("test-pool-123");

    // Add a test asset pair
    const assetPair = {
      assetA: Asset.native(),
      assetB: new Asset(
        "USDC",
        "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5"
      ),
    };
    monitor.addAssetPair(assetPair);

    const status = monitor.getStatus();
    expect(status.monitoredPools).toContain("test-pool-123");
    expect(status.monitoredAssetPairs).toContain("XLM-USDC");
  });

  it("should calculate volatility from price data", async () => {
    const indexer = factory.getIndexer();

    const priceHistory = [
      { timestamp: "2023-12-01T10:00:00Z", price: "1.00", volume: "1000" },
      { timestamp: "2023-12-01T11:00:00Z", price: "1.02", volume: "1100" },
      { timestamp: "2023-12-01T12:00:00Z", price: "0.98", volume: "900" },
      { timestamp: "2023-12-01T13:00:00Z", price: "1.01", volume: "1050" },
    ];

    const volatility = await indexer.calculateVolatility(priceHistory);
    expect(typeof volatility).toBe("number");
    expect(volatility).toBeGreaterThanOrEqual(0);
  });
});
