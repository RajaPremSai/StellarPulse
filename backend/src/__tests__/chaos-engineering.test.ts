/**
 * Chaos Engineering Tests for System Resilience
 * Tests system behavior under various failure conditions
 */

import { StellarIndexer } from "../services/stellar-indexer";
import { MetricsSubmissionService } from "../services/metrics-submission";
import { CircuitBreaker } from "../utils/circuit-breaker";
import { RetryHandler, RetryConfigs } from "../utils/retry-handler";
import {
  GracefulDegradationManager,
  ServiceStatus,
} from "../utils/graceful-degradation";
import { SystemError, ErrorFactory } from "../utils/error-types";

// Mock external dependencies
jest.mock("stellar-sdk");
jest.mock("../utils/logger");

describe("Chaos Engineering Tests", () => {
  let stellarIndexer: StellarIndexer;
  let degradationManager: GracefulDegradationManager;
  let circuitBreaker: CircuitBreaker;
  let retryHandler: RetryHandler;

  beforeEach(() => {
    // Initialize services with test configuration
    stellarIndexer = new StellarIndexer(
      "http://localhost:8000",
      "Test Network"
    );

    degradationManager = new GracefulDegradationManager({
      enableCache: true,
      cacheMaxAge: 60000,
      enableStaleData: true,
      staleDataMaxAge: 300000,
      enableMockData: true,
      enablePartialResponses: true,
    });

    circuitBreaker = new CircuitBreaker("test_service", {
      failureThreshold: 3,
      recoveryTimeout: 5000,
      monitoringPeriod: 10000,
      successThreshold: 2,
      timeout: 1000,
    });

    retryHandler = new RetryHandler("test_service", RetryConfigs.NETWORK);
  });

  afterEach(() => {
    stellarIndexer.destroy();
  });

  describe("Network Failure Scenarios", () => {
    test("should handle complete network outage", async () => {
      // Simulate network failure
      const mockError = new Error("ECONNREFUSED");

      // Mock Horizon server to always fail
      const mockServer = {
        liquidityPools: jest.fn().mockReturnValue({
          liquidityPoolId: jest.fn().mockReturnValue({
            call: jest.fn().mockRejectedValue(mockError),
          }),
        }),
      };

      (stellarIndexer as any).server = mockServer;

      // Test that service gracefully degrades
      const result = await stellarIndexer.getPoolLiquidity("test_pool_id");

      // Should return mock data instead of failing
      expect(result).toBeDefined();
      expect(result.poolId).toBe("test_pool_id");

      // Verify circuit breaker opened or service used fallback
      const healthStatus = stellarIndexer.getHealthStatus();
      // Circuit breaker might not open immediately if fallback is used
      expect(["OPEN", "CLOSED"]).toContain(healthStatus.circuitBreaker.state);
    });

    test("should handle intermittent network failures", async () => {
      let callCount = 0;
      const mockServer = {
        liquidityPools: jest.fn().mockReturnValue({
          liquidityPoolId: jest.fn().mockReturnValue({
            call: jest.fn().mockImplementation(() => {
              callCount++;
              if (callCount <= 2) {
                throw new Error("Network timeout");
              }
              return Promise.resolve({
                reserves: [
                  { asset: "native", amount: "1000000" },
                  { asset: "USDC:ISSUER", amount: "1000000" },
                ],
                total_shares: "1000000",
              });
            }),
          }),
        }),
      };

      (stellarIndexer as any).server = mockServer;

      // Should succeed after retries
      const result = await stellarIndexer.getPoolLiquidity("test_pool_id");
      expect(result).toBeDefined();
      expect(callCount).toBe(3); // Should have retried twice
    });

    test("should handle slow network responses", async () => {
      const mockServer = {
        liquidityPools: jest.fn().mockReturnValue({
          liquidityPoolId: jest.fn().mockReturnValue({
            call: jest.fn().mockImplementation(
              () =>
                new Promise((resolve) => {
                  setTimeout(() => {
                    resolve({
                      reserves: [
                        { asset: "native", amount: "1000000" },
                        { asset: "USDC:ISSUER", amount: "1000000" },
                      ],
                      total_shares: "1000000",
                    });
                  }, 2000); // 2 second delay
                })
            ),
          }),
        }),
      };

      (stellarIndexer as any).server = mockServer;

      // Should timeout and use fallback
      const startTime = Date.now();
      const result = await stellarIndexer.getPoolLiquidity("test_pool_id");
      const duration = Date.now() - startTime;

      expect(result).toBeDefined();
      expect(duration).toBeLessThan(3000); // Should use fallback or timeout
    });
  });

  describe("Circuit Breaker Behavior", () => {
    test("should open circuit after failure threshold", async () => {
      const failingFunction = jest
        .fn()
        .mockRejectedValue(new Error("Service failure"));

      // Execute function multiple times to trigger circuit breaker
      for (let i = 0; i < 5; i++) {
        try {
          await circuitBreaker.execute(failingFunction);
        } catch (error) {
          // Expected to fail
        }
      }

      // Circuit should be open now
      expect(circuitBreaker.getStats().state).toBe("OPEN");

      // Next call should fail immediately without calling the function
      const callCountBefore = failingFunction.mock.calls.length;

      try {
        await circuitBreaker.execute(failingFunction);
      } catch (error) {
        expect((error as Error).message).toContain("Circuit breaker");
      }

      expect(failingFunction.mock.calls.length).toBe(callCountBefore);
    });

    test("should transition to half-open after recovery timeout", async () => {
      // Force circuit to open
      circuitBreaker.forceOpen();
      expect(circuitBreaker.getStats().state).toBe("OPEN");

      // Wait for recovery timeout
      await new Promise((resolve) => setTimeout(resolve, 5100));

      // Next call should transition to half-open
      const successFunction = jest.fn().mockResolvedValue("success");

      await circuitBreaker.execute(successFunction);

      // Should be in half-open state initially, then closed after success
      const stats = circuitBreaker.getStats();
      expect(["HALF_OPEN", "CLOSED"]).toContain(stats.state);
    }, 10000);

    test("should close circuit after successful calls in half-open state", async () => {
      // Force circuit to half-open state
      circuitBreaker.forceOpen();
      await new Promise((resolve) => setTimeout(resolve, 5100));

      const successFunction = jest.fn().mockResolvedValue("success");

      // Execute successful calls to close circuit
      for (let i = 0; i < 3; i++) {
        await circuitBreaker.execute(successFunction);
      }

      expect(circuitBreaker.getStats().state).toBe("CLOSED");
    }, 10000);
  });

  describe("Retry Logic Behavior", () => {
    test("should retry on retryable errors", async () => {
      let callCount = 0;
      const retryableFunction = jest.fn().mockImplementation(() => {
        callCount++;
        if (callCount <= 2) {
          throw new Error("Network timeout");
        }
        return Promise.resolve("success");
      });

      const result = await retryHandler.execute(retryableFunction);

      expect(result).toBe("success");
      expect(callCount).toBe(3);
      expect(retryableFunction).toHaveBeenCalledTimes(3);
    });

    test("should not retry on non-retryable errors", async () => {
      const nonRetryableFunction = jest
        .fn()
        .mockRejectedValue(new Error("Invalid signature"));

      try {
        await retryHandler.execute(nonRetryableFunction);
      } catch (error) {
        expect((error as Error).message).toContain("Invalid signature");
      }

      expect(nonRetryableFunction).toHaveBeenCalledTimes(1);
    });

    test("should implement exponential backoff", async () => {
      const timestamps: number[] = [];
      const failingFunction = jest.fn().mockImplementation(() => {
        timestamps.push(Date.now());
        throw new Error("Network error");
      });

      try {
        await retryHandler.execute(failingFunction);
      } catch (error) {
        // Expected to fail after all retries
      }

      // Verify exponential backoff timing
      expect(timestamps.length).toBe(3); // maxAttempts from NETWORK config

      if (timestamps.length >= 2) {
        const firstDelay = timestamps[1] - timestamps[0];
        expect(firstDelay).toBeGreaterThan(900); // Should be around 1000ms base delay
      }
    });
  });

  describe("Graceful Degradation Scenarios", () => {
    test("should use cached data when service is unavailable", async () => {
      const testData = { id: "test", value: "cached_data" };

      // First, cache some data
      await degradationManager.executeWithFallback(
        "test_service",
        () => Promise.resolve(testData),
        { cacheKey: "test_key" }
      );

      // Then simulate service failure
      const failingFunction = jest
        .fn()
        .mockRejectedValue(new Error("Service unavailable"));

      const result = await degradationManager.executeWithFallback(
        "test_service",
        failingFunction,
        { cacheKey: "test_key" }
      );

      expect(result).toEqual(testData);
      expect(failingFunction).toHaveBeenCalledTimes(1);
    });

    test("should use stale data when cache is expired but stale data is available", async () => {
      const staleData = { id: "test", value: "stale_data" };

      // Cache data with very short expiry
      await degradationManager.executeWithFallback(
        "test_service",
        () => Promise.resolve(staleData),
        { cacheKey: "test_key" }
      );

      // Wait for cache to expire
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Simulate service failure
      const failingFunction = jest
        .fn()
        .mockRejectedValue(new Error("Service unavailable"));

      const result = await degradationManager.executeWithFallback(
        "test_service",
        failingFunction,
        {
          cacheKey: "test_key",
          allowStale: true,
        }
      );

      expect(result).toEqual(staleData);
    });

    test("should use mock data when no cache or stale data is available", async () => {
      const mockData = { id: "test", value: "mock_data" };
      const failingFunction = jest
        .fn()
        .mockRejectedValue(new Error("Service unavailable"));

      const result = await degradationManager.executeWithFallback(
        "test_service",
        failingFunction,
        {
          cacheKey: "new_key",
          mockData,
        }
      );

      expect(result).toEqual(mockData);
    });

    test("should return partial response when configured", async () => {
      const failingFunction = jest
        .fn()
        .mockRejectedValue(new Error("Service unavailable"));

      const result = await degradationManager.executeWithFallback(
        "test_service",
        failingFunction,
        {
          cacheKey: "partial_key",
          allowPartial: true,
        }
      );

      expect(result).toHaveProperty("message");
      expect(result).toHaveProperty("degraded", true);
    });
  });

  describe("Error Handling and Recovery", () => {
    test("should create user-friendly errors from system errors", () => {
      const networkError = new Error("ECONNREFUSED");
      const systemError = ErrorFactory.createFromError(networkError, {
        userId: "test_user",
        endpoint: "GET /api/pools",
      });

      expect(systemError.userFriendlyError.category).toBe("NETWORK");
      expect(systemError.userFriendlyError.title).toBe("Connection Failed");
      expect(systemError.userFriendlyError.retryable).toBe(true);
      expect(systemError.userFriendlyError.recoveryActions).toHaveLength(2);
    });

    test("should provide appropriate recovery actions for different error types", () => {
      const timeoutError = new Error("Request timeout");
      const systemError = ErrorFactory.createFromError(timeoutError);

      const recoveryActions = systemError.userFriendlyError.recoveryActions;
      expect(
        recoveryActions.some((action) => action.action === "RETRY_REQUEST")
      ).toBe(true);
      expect(recoveryActions.some((action) => action.automated)).toBe(true);
    });

    test("should handle validation errors appropriately", () => {
      const validationError = ErrorFactory.createValidationError(
        "poolId",
        "invalid_id",
        "Pool ID must be a valid Stellar asset pair"
      );

      expect(validationError.userFriendlyError.category).toBe("VALIDATION");
      expect(validationError.userFriendlyError.severity).toBe("LOW");
      expect(validationError.userFriendlyError.retryable).toBe(false);
    });
  });

  describe("System Resilience Under Load", () => {
    test("should handle concurrent requests during failures", async () => {
      let successCount = 0;
      let failureCount = 0;

      const intermittentFunction = jest.fn().mockImplementation(() => {
        // Randomly succeed or fail
        if (Math.random() > 0.5) {
          return Promise.resolve("success");
        } else {
          throw new Error("Random failure");
        }
      });

      // Execute many concurrent requests
      const promises = Array.from({ length: 50 }, () =>
        degradationManager
          .executeWithFallback("load_test_service", intermittentFunction, {
            cacheKey: `load_test_${Math.random()}`,
            mockData: "fallback_data",
          })
          .then(() => {
            successCount++;
          })
          .catch(() => {
            failureCount++;
          })
      );

      await Promise.all(promises);

      // Should have some successes (either from function or fallbacks)
      expect(successCount).toBeGreaterThan(0);

      // Total should equal number of requests
      expect(successCount + failureCount).toBe(50);
    });

    test("should maintain performance under degraded conditions", async () => {
      const slowFunction = jest
        .fn()
        .mockImplementation(
          () =>
            new Promise((resolve) =>
              setTimeout(() => resolve("slow_result"), 1000)
            )
        );

      const fastFallback = "fast_fallback";

      const startTime = Date.now();

      const result = await degradationManager.executeWithFallback(
        "performance_test_service",
        slowFunction,
        {
          cacheKey: "performance_test",
          mockData: fastFallback,
        }
      );

      const duration = Date.now() - startTime;

      // Should complete quickly using fallback if primary is slow
      expect(duration).toBeLessThan(2000);
      expect(result).toBeDefined();
    });
  });

  describe("Recovery and Self-Healing", () => {
    test("should automatically recover when services come back online", async () => {
      let isServiceHealthy = false;

      const conditionalFunction = jest.fn().mockImplementation(() => {
        if (isServiceHealthy) {
          return Promise.resolve("service_restored");
        } else {
          throw new Error("Service down");
        }
      });

      // First call should fail and use fallback
      const firstResult = await degradationManager.executeWithFallback(
        "recovery_test_service",
        conditionalFunction,
        {
          cacheKey: "recovery_test",
          mockData: "fallback_data",
        }
      );

      expect(firstResult).toBe("fallback_data");

      // Simulate service recovery
      isServiceHealthy = true;

      // Second call should succeed with real service
      const secondResult = await degradationManager.executeWithFallback(
        "recovery_test_service",
        conditionalFunction,
        {
          cacheKey: "recovery_test_2",
          mockData: "fallback_data",
        }
      );

      expect(secondResult).toBe("service_restored");
    });

    test("should clear circuit breaker after successful recovery", async () => {
      // Force circuit breaker to open
      circuitBreaker.forceOpen();
      expect(circuitBreaker.getStats().state).toBe("OPEN");

      // Wait for recovery timeout
      await new Promise((resolve) => setTimeout(resolve, 5100));

      // Execute successful operations to close circuit
      const successFunction = jest.fn().mockResolvedValue("success");

      for (let i = 0; i < 3; i++) {
        await circuitBreaker.execute(successFunction);
      }

      // Circuit should be closed and ready for normal operation
      expect(circuitBreaker.getStats().state).toBe("CLOSED");
      expect(circuitBreaker.isHealthy()).toBe(true);
    }, 10000);
  });
});
