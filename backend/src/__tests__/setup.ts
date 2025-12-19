import { logger } from "../utils/logger";

// Global test setup
beforeAll(() => {
  // Set test environment
  process.env.NODE_ENV = "test";

  // Suppress logs during testing unless explicitly needed
  logger.level = "error";

  // Set test database URL if not provided
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL =
      "postgresql://test:test@localhost:5432/test_liquidity_engine";
  }

  // Set test API configuration
  process.env.PORT = "3001";
  process.env.JWT_SECRET = "test-jwt-secret-key-for-testing-only";
  process.env.STELLAR_NETWORK = "TESTNET";

  // Mock external services in test environment
  if (process.env.NODE_ENV === "test") {
    // Mock Stellar Horizon API
    process.env.STELLAR_HORIZON_URL = "https://horizon-testnet.stellar.org";

    // Mock signing keys for testing
    process.env.METRICS_SIGNING_KEY =
      "SCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU";
  }
});

afterAll(() => {
  // Cleanup after all tests
  // Close any open connections, clear intervals, etc.
});

// Global error handler for unhandled promises
process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

// Increase timeout for integration tests
jest.setTimeout(30000);
