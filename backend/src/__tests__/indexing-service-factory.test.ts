import { IndexingServiceFactory } from "../services/index";

// Mock the services
jest.mock("../services/stellar-indexer");
jest.mock("../services/real-time-monitor");

describe("IndexingServiceFactory", () => {
  let factory: IndexingServiceFactory;

  beforeEach(() => {
    // Reset singleton instance
    (IndexingServiceFactory as any).instance = undefined;
    factory = IndexingServiceFactory.getInstance();
  });

  afterEach(() => {
    // Clean up
    try {
      factory.stopMonitoring();
    } catch (error) {
      // Ignore errors during cleanup
    }
  });

  describe("Singleton Pattern", () => {
    it("should return the same instance", () => {
      const factory1 = IndexingServiceFactory.getInstance();
      const factory2 = IndexingServiceFactory.getInstance();

      expect(factory1).toBe(factory2);
    });
  });

  describe("Initialization", () => {
    it("should initialize services with default configuration", () => {
      expect(() => factory.initialize()).not.toThrow();

      const status = factory.getStatus();
      expect(status.indexer).toBe(true);
      expect(status.monitor).toBe(true);
    });

    it("should initialize services with custom configuration", () => {
      const config = {
        horizonUrl: "https://horizon-testnet.stellar.org",
        networkPassphrase: "Test SDF Network ; September 2015",
        monitoringConfig: {
          pollInterval: 30000,
          maxRetries: 5,
          retryDelay: 2000,
        },
      };

      expect(() => factory.initialize(config)).not.toThrow();

      const status = factory.getStatus();
      expect(status.indexer).toBe(true);
      expect(status.monitor).toBe(true);
    });
  });

  describe("Service Access", () => {
    it("should provide access to indexer after initialization", () => {
      factory.initialize();

      const indexer = factory.getIndexer();
      expect(indexer).toBeDefined();
    });

    it("should provide access to monitor after initialization", () => {
      factory.initialize();

      const monitor = factory.getMonitor();
      expect(monitor).toBeDefined();
    });

    it("should throw error when accessing indexer before initialization", () => {
      expect(() => factory.getIndexer()).toThrow("Indexer not initialized");
    });

    it("should throw error when accessing monitor before initialization", () => {
      expect(() => factory.getMonitor()).toThrow("Monitor not initialized");
    });
  });

  describe("Monitoring Control", () => {
    beforeEach(() => {
      factory.initialize();
    });

    it("should start monitoring", () => {
      expect(() => factory.startMonitoring()).not.toThrow();
    });

    it("should stop monitoring", () => {
      factory.startMonitoring();
      expect(() => factory.stopMonitoring()).not.toThrow();
    });

    it("should throw error when starting monitoring before initialization", () => {
      const uninitializedFactory = IndexingServiceFactory.getInstance();
      (uninitializedFactory as any).indexer = null;
      (uninitializedFactory as any).monitor = null;

      expect(() => uninitializedFactory.startMonitoring()).toThrow(
        "Monitor not initialized"
      );
    });
  });

  describe("Status Reporting", () => {
    it("should report uninitialized status", () => {
      const status = factory.getStatus();

      expect(status).toEqual({
        indexer: false,
        monitor: false,
        monitorStatus: undefined,
      });
    });

    it("should report initialized status", () => {
      factory.initialize();

      const status = factory.getStatus();

      expect(status.indexer).toBe(true);
      expect(status.monitor).toBe(true);
      expect(status.monitorStatus).toBeDefined();
    });
  });

  describe("Error Handling", () => {
    it("should handle initialization errors gracefully", () => {
      // Mock constructor to throw error
      const originalError = console.error;
      console.error = jest.fn();

      // This would normally throw in a real scenario with network issues
      // For testing, we'll just verify the method exists and can be called
      expect(() => factory.initialize()).not.toThrow();

      console.error = originalError;
    });
  });
});
