import request from "supertest";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { logger } from "../utils/logger";
import apiRoutes from "../routes";

// Create test app
const createTestApp = () => {
  const app = express();

  app.use(helmet());
  app.use(cors({ origin: "http://localhost:3000", credentials: true }));
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  app.get("/health", (req, res) => {
    res.json({
      status: "OK",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      uptime: process.uptime(),
    });
  });

  app.use("/api/v1", apiRoutes);

  app.use(
    (
      err: Error,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      logger.error("Unhandled error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  app.use("*", (req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  return app;
};

const app = createTestApp();

describe("API Performance Tests", () => {
  afterAll(() => {
    // Clean up any intervals or timers
    const { cleanupInterval } = require("../middleware/cache");
    if (cleanupInterval) {
      clearInterval(cleanupInterval);
    }
  });

  describe("Load Testing", () => {
    test("Should handle concurrent pool requests", async () => {
      const concurrentRequests = 20;
      const startTime = Date.now();

      const requests = Array.from({ length: concurrentRequests }, () =>
        request(app).get("/api/v1/pools")
      );

      const responses = await Promise.all(requests);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // All requests should succeed
      responses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("pools");
      });

      // Should complete within reasonable time (5 seconds for 20 requests)
      expect(totalTime).toBeLessThan(5000);

      // Average response time should be reasonable
      const avgResponseTime = totalTime / concurrentRequests;
      expect(avgResponseTime).toBeLessThan(250); // 250ms average

      console.log(`Concurrent requests: ${concurrentRequests}`);
      console.log(`Total time: ${totalTime}ms`);
      console.log(`Average response time: ${avgResponseTime}ms`);
    });

    test("Should handle mixed endpoint load", async () => {
      const testUserAddress =
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU";
      const startTime = Date.now();

      const requests = [
        // Pool requests
        ...Array.from({ length: 5 }, () => request(app).get("/api/v1/pools")),
        ...Array.from({ length: 3 }, () =>
          request(app).get("/api/v1/pools/USDC-XLM-001")
        ),

        // Position requests
        ...Array.from({ length: 4 }, () =>
          request(app).get(`/api/v1/positions/${testUserAddress}`)
        ),
        ...Array.from({ length: 2 }, () =>
          request(app).get(`/api/v1/positions/${testUserAddress}/summary`)
        ),

        // Reward requests
        ...Array.from({ length: 4 }, () =>
          request(app).get(`/api/v1/rewards/${testUserAddress}`)
        ),
        ...Array.from({ length: 2 }, () =>
          request(app).get(`/api/v1/rewards/${testUserAddress}/claimable`)
        ),
      ];

      const responses = await Promise.all(requests);
      const endTime = Date.now();
      const totalTime = endTime - startTime;

      // All requests should succeed
      responses.forEach((response) => {
        expect(response.status).toBe(200);
      });

      // Should complete within reasonable time
      expect(totalTime).toBeLessThan(3000);

      console.log(
        `Mixed load test - ${requests.length} requests in ${totalTime}ms`
      );
    });

    test("Should benefit from caching", async () => {
      // First request (cache miss)
      const startTime1 = Date.now();
      const response1 = await request(app).get("/api/v1/pools");
      const time1 = Date.now() - startTime1;

      expect(response1.status).toBe(200);
      expect(response1.headers["x-cache"]).toBe("MISS");

      // Second request (cache hit)
      const startTime2 = Date.now();
      const response2 = await request(app).get("/api/v1/pools");
      const time2 = Date.now() - startTime2;

      expect(response2.status).toBe(200);
      expect(response2.headers["x-cache"]).toBe("HIT");

      // Cached response should be faster
      expect(time2).toBeLessThan(time1);

      console.log(`Cache miss: ${time1}ms, Cache hit: ${time2}ms`);
    });
  });

  describe("Memory Usage", () => {
    test("Should not leak memory with many requests", async () => {
      const initialMemory = process.memoryUsage();

      // Make many requests
      const requests = Array.from({ length: 100 }, (_, i) => {
        if (i % 3 === 0) return request(app).get("/api/v1/pools");
        if (i % 3 === 1) return request(app).get("/api/v1/stats");
        return request(app).get("/health");
      });

      await Promise.all(requests);

      // Force garbage collection if available
      if (global.gc) {
        global.gc();
      }

      const finalMemory = process.memoryUsage();
      const memoryIncrease = finalMemory.heapUsed - initialMemory.heapUsed;

      // Memory increase should be reasonable (less than 50MB)
      expect(memoryIncrease).toBeLessThan(50 * 1024 * 1024);

      console.log(
        `Memory increase: ${Math.round(memoryIncrease / 1024 / 1024)}MB`
      );
    });
  });

  describe("Error Handling Performance", () => {
    test("Should handle validation errors efficiently", async () => {
      const startTime = Date.now();

      const requests = Array.from(
        { length: 10 },
        () => request(app).get("/api/v1/pools?page=0") // Invalid page
      );

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      // All should return validation errors quickly
      responses.forEach((response) => {
        expect(response.status).toBe(400);
        expect(response.body.error).toBe("Validation failed");
      });

      // Should be fast even with errors
      expect(totalTime).toBeLessThan(1000);

      console.log(
        `Error handling: ${requests.length} requests in ${totalTime}ms`
      );
    });

    test("Should handle 404s efficiently", async () => {
      const startTime = Date.now();

      const requests = Array.from({ length: 10 }, () =>
        request(app).get("/api/v1/nonexistent")
      );

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      responses.forEach((response) => {
        expect(response.status).toBe(404);
      });

      expect(totalTime).toBeLessThan(500);

      console.log(
        `404 handling: ${requests.length} requests in ${totalTime}ms`
      );
    });
  });

  describe("Rate Limiting Performance", () => {
    test("Should apply rate limiting without significant overhead", async () => {
      const startTime = Date.now();

      // Make requests up to the rate limit
      const requests = Array.from({ length: 50 }, () =>
        request(app).get("/api/v1/health")
      );

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      // Most should succeed, some might be rate limited
      const successCount = responses.filter((r) => r.status === 200).length;
      const rateLimitedCount = responses.filter((r) => r.status === 429).length;

      expect(successCount + rateLimitedCount).toBe(50);
      expect(totalTime).toBeLessThan(2000);

      console.log(
        `Rate limiting: ${successCount} success, ${rateLimitedCount} limited in ${totalTime}ms`
      );
    });
  });
});
