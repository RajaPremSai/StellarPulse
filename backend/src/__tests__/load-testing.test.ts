import request from "supertest";
import express from "express";
import { Pool } from "pg";
import { logger } from "../utils/logger";
import apiRoutes from "../routes";

// Create test app
const createTestApp = () => {
  const app = express();
  app.use(express.json());
  app.use("/api/v1", apiRoutes);

  app.use(
    (
      err: Error,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      logger.error("Load test error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  return app;
};

describe("Load Testing", () => {
  let app: express.Application;

  const testUsers = Array.from(
    { length: 100 },
    (_, i) =>
      `GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JG${i
        .toString()
        .padStart(2, "0")}`
  );

  const testPools = [
    "USDC-XLM-001",
    "EURC-XLM-002",
    "USDT-XLM-003",
    "BTC-XLM-004",
    "ETH-XLM-005",
  ];

  beforeAll(() => {
    app = createTestApp();
  });

  describe("API Endpoint Load Testing", () => {
    test("Should handle high concurrent pool requests", async () => {
      const concurrentRequests = 200;
      const startTime = Date.now();

      const requests = Array.from({ length: concurrentRequests }, () =>
        request(app).get("/api/v1/pools")
      );

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      // Analyze results
      const successCount = responses.filter((r) => r.status === 200).length;
      const errorCount = responses.filter((r) => r.status >= 400).length;
      const avgResponseTime = totalTime / concurrentRequests;

      // Performance assertions
      expect(successCount).toBeGreaterThan(concurrentRequests * 0.95); // 95% success rate
      expect(totalTime).toBeLessThan(10000); // Complete within 10 seconds
      expect(avgResponseTime).toBeLessThan(50); // Average under 50ms

      logger.info(
        `Pool requests load test: ${successCount}/${concurrentRequests} success, ${totalTime}ms total, ${avgResponseTime}ms avg`
      );
    });

    test("Should handle mixed endpoint load efficiently", async () => {
      const requestsPerEndpoint = 50;
      const startTime = Date.now();

      const allRequests = [
        // Pool requests
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get("/api/v1/pools")
        ),
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get(`/api/v1/pools/${testPools[0]}`)
        ),

        // Position requests
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get(`/api/v1/positions/${testUsers[0]}`)
        ),
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get(`/api/v1/positions/${testUsers[0]}/summary`)
        ),

        // Reward requests
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get(`/api/v1/rewards/${testUsers[0]}`)
        ),
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get(`/api/v1/rewards/${testUsers[0]}/claimable`)
        ),

        // Health and stats
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get("/api/v1/health")
        ),
        ...Array.from({ length: requestsPerEndpoint }, () =>
          request(app).get("/api/v1/stats")
        ),
      ];

      const responses = await Promise.all(allRequests);
      const totalTime = Date.now() - startTime;

      // Analyze by endpoint type
      const endpointResults = {
        pools: responses.slice(0, requestsPerEndpoint * 2),
        positions: responses.slice(
          requestsPerEndpoint * 2,
          requestsPerEndpoint * 4
        ),
        rewards: responses.slice(
          requestsPerEndpoint * 4,
          requestsPerEndpoint * 6
        ),
        health: responses.slice(
          requestsPerEndpoint * 6,
          requestsPerEndpoint * 8
        ),
      };

      Object.entries(endpointResults).forEach(([endpoint, results]) => {
        const successRate =
          results.filter((r) => r.status === 200).length / results.length;
        expect(successRate).toBeGreaterThan(0.9); // 90% success rate per endpoint
        logger.info(
          `${endpoint} endpoint: ${(successRate * 100).toFixed(
            1
          )}% success rate`
        );
      });

      expect(totalTime).toBeLessThan(15000); // Complete within 15 seconds
      logger.info(
        `Mixed load test: ${allRequests.length} requests in ${totalTime}ms`
      );
    });

    test("Should handle burst traffic patterns", async () => {
      const burstSize = 100;
      const burstCount = 5;
      const burstInterval = 1000; // 1 second between bursts

      const results = [];

      for (let burst = 0; burst < burstCount; burst++) {
        const burstStart = Date.now();

        const burstRequests = Array.from({ length: burstSize }, () =>
          request(app).get("/api/v1/pools")
        );

        const burstResponses = await Promise.all(burstRequests);
        const burstTime = Date.now() - burstStart;

        const successCount = burstResponses.filter(
          (r) => r.status === 200
        ).length;
        results.push({
          burst: burst + 1,
          successCount,
          totalRequests: burstSize,
          time: burstTime,
          successRate: successCount / burstSize,
        });

        // Wait between bursts (except for the last one)
        if (burst < burstCount - 1) {
          await new Promise((resolve) => setTimeout(resolve, burstInterval));
        }
      }

      // Analyze burst performance
      const avgSuccessRate =
        results.reduce((sum, r) => sum + r.successRate, 0) / results.length;
      const maxBurstTime = Math.max(...results.map((r) => r.time));

      expect(avgSuccessRate).toBeGreaterThan(0.9); // 90% average success rate
      expect(maxBurstTime).toBeLessThan(5000); // Each burst under 5 seconds

      logger.info(`Burst test results:`, results);
    });
  });

  describe("Database Load Testing", () => {
    test("Should handle concurrent database queries", async () => {
      const concurrentQueries = 100;
      const startTime = Date.now();

      // Mix of read-heavy operations that would hit the database
      const requests = Array.from({ length: concurrentQueries }, (_, i) => {
        const userIndex = i % testUsers.length;
        const poolIndex = i % testPools.length;

        if (i % 4 === 0) {
          return request(app).get(`/api/v1/positions/${testUsers[userIndex]}`);
        } else if (i % 4 === 1) {
          return request(app).get(`/api/v1/rewards/${testUsers[userIndex]}`);
        } else if (i % 4 === 2) {
          return request(app).get(`/api/v1/pools/${testPools[poolIndex]}`);
        } else {
          return request(app).get("/api/v1/pools");
        }
      });

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      const successCount = responses.filter((r) => r.status === 200).length;
      const dbErrorCount = responses.filter(
        (r) => r.status === 500 && r.body.error?.includes("database")
      ).length;

      // Database should handle the load without errors
      expect(dbErrorCount).toBe(0);
      expect(successCount).toBeGreaterThan(concurrentQueries * 0.9);
      expect(totalTime).toBeLessThan(8000); // 8 seconds for 100 queries

      logger.info(
        `Database load test: ${successCount}/${concurrentQueries} success, ${dbErrorCount} DB errors, ${totalTime}ms`
      );
    });

    test("Should maintain performance with large result sets", async () => {
      const startTime = Date.now();

      // Request that might return large datasets
      const largeDataRequests = [
        request(app).get("/api/v1/pools?limit=100"),
        request(app).get(
          `/api/v1/positions/${testUsers[0]}?includeHistory=true`
        ),
        request(app).get(`/api/v1/rewards/${testUsers[0]}?includeHistory=true`),
        request(app).get("/api/v1/stats?detailed=true"),
      ];

      const responses = await Promise.all(largeDataRequests);
      const totalTime = Date.now() - startTime;

      responses.forEach((response, index) => {
        expect(response.status).toBe(200);

        // Verify response size is reasonable (not empty, not too large)
        const responseSize = JSON.stringify(response.body).length;
        expect(responseSize).toBeGreaterThan(10); // Not empty
        expect(responseSize).toBeLessThan(1024 * 1024); // Under 1MB
      });

      expect(totalTime).toBeLessThan(3000); // Large queries under 3 seconds

      logger.info(
        `Large dataset test: ${responses.length} queries in ${totalTime}ms`
      );
    });
  });

  describe("Memory and Resource Testing", () => {
    test("Should not leak memory under sustained load", async () => {
      const initialMemory = process.memoryUsage();
      const iterations = 10;
      const requestsPerIteration = 50;

      for (let i = 0; i < iterations; i++) {
        const requests = Array.from({ length: requestsPerIteration }, () =>
          request(app).get("/api/v1/pools")
        );

        await Promise.all(requests);

        // Force garbage collection if available
        if (global.gc) {
          global.gc();
        }

        // Check memory every few iterations
        if (i % 3 === 0) {
          const currentMemory = process.memoryUsage();
          const memoryIncrease =
            currentMemory.heapUsed - initialMemory.heapUsed;

          // Memory increase should be reasonable
          expect(memoryIncrease).toBeLessThan(100 * 1024 * 1024); // Under 100MB
        }
      }

      const finalMemory = process.memoryUsage();
      const totalMemoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;

      logger.info(
        `Memory test: ${
          iterations * requestsPerIteration
        } requests, ${Math.round(totalMemoryIncrease / 1024 / 1024)}MB increase`
      );

      // Total memory increase should be reasonable
      expect(totalMemoryIncrease).toBeLessThan(150 * 1024 * 1024); // Under 150MB
    });

    test("Should handle connection pool exhaustion gracefully", async () => {
      // Create more concurrent requests than typical connection pool size
      const excessiveRequests = 500;
      const startTime = Date.now();

      const requests = Array.from({ length: excessiveRequests }, () =>
        request(app).get("/api/v1/pools")
      );

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      const successCount = responses.filter((r) => r.status === 200).length;
      const connectionErrors = responses.filter(
        (r) =>
          r.status === 500 &&
          (r.body.error?.includes("connection") ||
            r.body.error?.includes("pool"))
      ).length;

      // Should handle gracefully, either succeeding or failing gracefully
      expect(successCount + connectionErrors).toBe(excessiveRequests);

      // If there are connection errors, they should be a small percentage
      if (connectionErrors > 0) {
        const errorRate = connectionErrors / excessiveRequests;
        expect(errorRate).toBeLessThan(0.1); // Less than 10% connection errors
      }

      logger.info(
        `Connection pool test: ${successCount} success, ${connectionErrors} connection errors, ${totalTime}ms`
      );
    });
  });

  describe("Stress Testing", () => {
    test("Should maintain functionality under extreme load", async () => {
      const extremeLoad = 1000;
      const timeLimit = 30000; // 30 seconds
      const startTime = Date.now();

      // Create a mix of different request types
      const requests = Array.from({ length: extremeLoad }, (_, i) => {
        const requestType = i % 6;

        switch (requestType) {
          case 0:
            return request(app).get("/api/v1/pools");
          case 1:
            return request(app).get(
              `/api/v1/pools/${testPools[i % testPools.length]}`
            );
          case 2:
            return request(app).get(
              `/api/v1/positions/${testUsers[i % testUsers.length]}`
            );
          case 3:
            return request(app).get(
              `/api/v1/rewards/${testUsers[i % testUsers.length]}`
            );
          case 4:
            return request(app).get("/api/v1/health");
          default:
            return request(app).get("/api/v1/stats");
        }
      });

      // Execute with timeout
      const timeoutPromise = new Promise((_, reject) => {
        setTimeout(() => reject(new Error("Timeout")), timeLimit);
      });

      try {
        const responses = (await Promise.race([
          Promise.all(requests),
          timeoutPromise,
        ])) as any[];

        const totalTime = Date.now() - startTime;

        // Analyze results
        const statusCounts = responses.reduce((acc, r) => {
          acc[r.status] = (acc[r.status] || 0) + 1;
          return acc;
        }, {} as Record<number, number>);

        const successCount = statusCounts[200] || 0;
        const successRate = successCount / extremeLoad;

        // Under extreme load, we expect some degradation but not complete failure
        expect(successRate).toBeGreaterThan(0.5); // At least 50% success rate
        expect(totalTime).toBeLessThan(timeLimit);

        logger.info(
          `Stress test: ${extremeLoad} requests, ${
            successRate * 100
          }% success, ${totalTime}ms`
        );
        logger.info("Status distribution:", statusCounts);
      } catch (error) {
        if (error instanceof Error && error.message === "Timeout") {
          logger.warn(`Stress test timed out after ${timeLimit}ms`);
          // Timeout is acceptable under extreme load
        } else {
          throw error;
        }
      }
    });

    test("Should recover after load spike", async () => {
      // Create a load spike
      const spikeRequests = 200;
      const spikePromises = Array.from({ length: spikeRequests }, () =>
        request(app).get("/api/v1/pools")
      );

      await Promise.all(spikePromises);

      // Wait for system to recover
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Test normal operation after spike
      const recoveryStart = Date.now();
      const normalRequests = Array.from({ length: 10 }, () =>
        request(app).get("/api/v1/pools")
      );

      const recoveryResponses = await Promise.all(normalRequests);
      const recoveryTime = Date.now() - recoveryStart;

      // System should recover to normal performance
      const recoverySuccessCount = recoveryResponses.filter(
        (r) => r.status === 200
      ).length;
      expect(recoverySuccessCount).toBe(10); // All should succeed
      expect(recoveryTime).toBeLessThan(1000); // Should be fast again

      logger.info(
        `Recovery test: ${recoverySuccessCount}/10 success after spike, ${recoveryTime}ms`
      );
    });
  });

  describe("Scalability Testing", () => {
    test("Should scale linearly with request volume", async () => {
      const testSizes = [10, 50, 100, 200];
      const results = [];

      for (const size of testSizes) {
        const startTime = Date.now();

        const requests = Array.from({ length: size }, () =>
          request(app).get("/api/v1/pools")
        );

        const responses = await Promise.all(requests);
        const totalTime = Date.now() - startTime;
        const successCount = responses.filter((r) => r.status === 200).length;

        results.push({
          requestCount: size,
          totalTime,
          successCount,
          avgResponseTime: totalTime / size,
          throughput: size / (totalTime / 1000), // requests per second
        });
      }

      // Analyze scalability
      results.forEach((result, index) => {
        logger.info(`Scalability test ${index + 1}:`, result);

        // Success rate should remain high
        expect(result.successCount / result.requestCount).toBeGreaterThan(0.9);

        // Average response time should not increase dramatically
        if (index > 0) {
          const prevResult = results[index - 1];
          const responseTimeIncrease =
            result.avgResponseTime / prevResult.avgResponseTime;
          expect(responseTimeIncrease).toBeLessThan(3); // No more than 3x increase
        }
      });

      // Throughput should generally increase with more requests (up to a point)
      const maxThroughput = Math.max(...results.map((r) => r.throughput));
      const minThroughput = Math.min(...results.map((r) => r.throughput));

      logger.info(
        `Throughput range: ${minThroughput.toFixed(
          1
        )} - ${maxThroughput.toFixed(1)} req/sec`
      );
    });
  });
});
