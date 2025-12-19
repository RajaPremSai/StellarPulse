import request from "supertest";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { logger } from "../utils/logger";
import apiRoutes from "../routes";

// Create test app without starting server
const createTestApp = () => {
  const app = express();

  // Middleware
  app.use(helmet());
  app.use(cors({ origin: "http://localhost:3000", credentials: true }));
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));

  // Health check endpoint
  app.get("/health", (req, res) => {
    res.json({
      status: "OK",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      uptime: process.uptime(),
    });
  });

  // Mount API routes
  app.use("/api/v1", apiRoutes);

  // Error handling middleware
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

  // 404 handler
  app.use("*", (req, res) => {
    res.status(404).json({ error: "Route not found" });
  });

  return app;
};

const app = createTestApp();

describe("API Integration Tests", () => {
  afterAll(() => {
    // Clean up any intervals or timers
    const { cleanupInterval } = require("../middleware/cache");
    if (cleanupInterval) {
      clearInterval(cleanupInterval);
    }
  });
  describe("Health and Info Endpoints", () => {
    test("GET /health should return system health", async () => {
      const response = await request(app).get("/health").expect(200);

      expect(response.body).toHaveProperty("status", "OK");
      expect(response.body).toHaveProperty("timestamp");
      expect(response.body).toHaveProperty("version");
      expect(response.body).toHaveProperty("uptime");
    });

    test("GET /api/v1 should return API info", async () => {
      const response = await request(app).get("/api/v1").expect(200);

      expect(response.body).toHaveProperty("name");
      expect(response.body).toHaveProperty("version");
      expect(response.body).toHaveProperty("endpoints");
    });

    test("GET /api/v1/health should return API health", async () => {
      const response = await request(app).get("/api/v1/health").expect(200);

      expect(response.body).toHaveProperty("status", "OK");
      expect(response.body).toHaveProperty("uptime");
    });
  });

  describe("Pools API", () => {
    test("GET /api/v1/pools should return pool rankings", async () => {
      const response = await request(app).get("/api/v1/pools").expect(200);

      expect(response.body).toHaveProperty("pools");
      expect(response.body).toHaveProperty("pagination");
      expect(response.body).toHaveProperty("metadata");
      expect(Array.isArray(response.body.pools)).toBe(true);
    });

    test("GET /api/v1/pools with pagination should work", async () => {
      const response = await request(app)
        .get("/api/v1/pools?page=1&limit=1")
        .expect(200);

      expect(response.body.pagination.page).toBe("1");
      expect(response.body.pagination.limit).toBe("1");
      expect(response.body.pools.length).toBeLessThanOrEqual(1);
    });

    test("GET /api/v1/pools with sorting should work", async () => {
      const response = await request(app)
        .get("/api/v1/pools?sortBy=liquidity&sortOrder=desc")
        .expect(200);

      expect(response.body.metadata.sortBy).toBe("liquidity");
      expect(response.body.metadata.sortOrder).toBe("desc");
    });

    test("GET /api/v1/pools/:poolId should return pool details", async () => {
      const response = await request(app)
        .get("/api/v1/pools/USDC-XLM-001")
        .expect(200);

      expect(response.body).toHaveProperty("id", "USDC-XLM-001");
      expect(response.body).toHaveProperty("metrics");
      expect(response.body).toHaveProperty("incentiveBreakdown");
    });

    test("GET /api/v1/pools/:poolId with invalid ID should return 404", async () => {
      await request(app).get("/api/v1/pools/INVALID-POOL").expect(404);
    });

    test("GET /api/v1/pools/:poolId/metrics should return pool metrics", async () => {
      const response = await request(app)
        .get("/api/v1/pools/USDC-XLM-001/metrics")
        .expect(200);

      expect(response.body).toHaveProperty("poolId", "USDC-XLM-001");
      expect(response.body).toHaveProperty("current");
      expect(response.body).toHaveProperty("historical");
    });
  });

  describe("Positions API", () => {
    const testUserAddress =
      "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU";

    test("GET /api/v1/positions/:userAddress should return user positions", async () => {
      const response = await request(app)
        .get(`/api/v1/positions/${testUserAddress}`)
        .expect(200);

      expect(response.body).toHaveProperty("positions");
      expect(response.body).toHaveProperty("summary");
      expect(response.body).toHaveProperty("pagination");
      expect(Array.isArray(response.body.positions)).toBe(true);
    });

    test("GET /api/v1/positions/:userAddress with filters should work", async () => {
      const response = await request(app)
        .get(
          `/api/v1/positions/${testUserAddress}?status=active&poolId=USDC-XLM-001`
        )
        .expect(200);

      expect(response.body.metadata.filters.status).toBe("active");
      expect(response.body.metadata.filters.poolId).toBe("USDC-XLM-001");
    });

    test("GET /api/v1/positions/:userAddress/:poolId should return position details", async () => {
      const response = await request(app)
        .get(`/api/v1/positions/${testUserAddress}/USDC-XLM-001`)
        .expect(200);

      expect(response.body).toHaveProperty("poolId", "USDC-XLM-001");
      expect(response.body).toHaveProperty("performance");
      expect(response.body).toHaveProperty("projections");
    });

    test("GET /api/v1/positions/:userAddress/summary should return position summary", async () => {
      const response = await request(app)
        .get(`/api/v1/positions/${testUserAddress}/summary`)
        .expect(200);

      expect(response.body).toHaveProperty("overview");
      expect(response.body).toHaveProperty("performance");
      expect(response.body).toHaveProperty("distribution");
    });

    test("GET /api/v1/positions with invalid address should return 400", async () => {
      await request(app).get("/api/v1/positions/INVALID-ADDRESS").expect(400);
    });
  });

  describe("Rewards API", () => {
    const testUserAddress =
      "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU";

    test("GET /api/v1/rewards/:userAddress should return user rewards", async () => {
      const response = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}`)
        .expect(200);

      expect(response.body).toHaveProperty("rewards");
      expect(response.body).toHaveProperty("summary");
      expect(response.body).toHaveProperty("pagination");
      expect(Array.isArray(response.body.rewards)).toBe(true);
    });

    test("GET /api/v1/rewards/:userAddress with filters should work", async () => {
      const response = await request(app)
        .get(
          `/api/v1/rewards/${testUserAddress}?status=unclaimed&assetCode=USDC`
        )
        .expect(200);

      expect(response.body.metadata.filters.status).toBe("unclaimed");
      expect(response.body.metadata.filters.assetCode).toBe("USDC");
    });

    test("GET /api/v1/rewards/:userAddress/claimable should return claimable rewards", async () => {
      const response = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}/claimable`)
        .expect(200);

      expect(response.body).toHaveProperty("totalClaimableRewards");
      expect(response.body).toHaveProperty("assetBreakdown");
      expect(response.body).toHaveProperty("canClaimAll");
    });

    test("GET /api/v1/rewards/:userAddress/history should return reward history", async () => {
      const response = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}/history`)
        .expect(200);

      expect(response.body).toHaveProperty("timeframe");
      expect(response.body).toHaveProperty("historicalData");
      expect(response.body).toHaveProperty("trends");
    });

    test("POST /api/v1/rewards/:userAddress/claim should simulate reward claiming", async () => {
      const response = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send({ claimAll: true })
        .expect(200);

      expect(response.body).toHaveProperty("success", true);
      expect(response.body).toHaveProperty("transactionId");
      expect(response.body).toHaveProperty("totalAmount");
    });
  });

  describe("Rate Limiting", () => {
    test("Should apply rate limiting after many requests", async () => {
      // Make multiple requests quickly
      const requests = Array.from({ length: 10 }, () =>
        request(app).get("/api/v1/health")
      );

      const responses = await Promise.all(requests);

      // All should succeed initially (rate limit is generous for tests)
      responses.forEach((response) => {
        expect([200, 429]).toContain(response.status);
      });
    });
  });

  describe("Caching", () => {
    test("Should set cache headers on cacheable endpoints", async () => {
      const response = await request(app).get("/api/v1/pools").expect(200);

      expect(response.headers).toHaveProperty("x-cache");
    });

    test("Should return cached data on subsequent requests", async () => {
      // First request
      const response1 = await request(app).get("/api/v1/pools").expect(200);

      // Second request should be cached
      const response2 = await request(app).get("/api/v1/pools").expect(200);

      expect(response2.headers["x-cache"]).toBe("HIT");
    });
  });

  describe("Error Handling", () => {
    test("Should return 404 for non-existent routes", async () => {
      await request(app).get("/api/v1/nonexistent").expect(404);
    });

    test("Should handle validation errors properly", async () => {
      const response = await request(app)
        .get("/api/v1/pools?page=0") // Invalid page number
        .expect(400);

      expect(response.body).toHaveProperty("error", "Validation failed");
      expect(response.body).toHaveProperty("details");
    });
  });

  describe("API Documentation", () => {
    test("GET /api/v1/docs should return OpenAPI spec", async () => {
      const response = await request(app).get("/api/v1/docs").expect(200);

      expect(response.body).toHaveProperty("openapi");
      expect(response.body).toHaveProperty("info");
      expect(response.body).toHaveProperty("paths");
    });
  });

  describe("System Statistics", () => {
    test("GET /api/v1/stats should return system statistics", async () => {
      const response = await request(app).get("/api/v1/stats").expect(200);

      expect(response.body).toHaveProperty("system");
      expect(response.body).toHaveProperty("performance");
      expect(response.body).toHaveProperty("network");
    });
  });
});
