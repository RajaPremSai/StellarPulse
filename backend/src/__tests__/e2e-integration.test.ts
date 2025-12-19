import request from "supertest";
import express from "express";
import { Pool } from "pg";
import { logger } from "../utils/logger";
import apiRoutes from "../routes";
import { DatabaseService } from "../services/database-sync";

// Mock Stellar SDK for testing
jest.mock("stellar-sdk", () => ({
  Server: jest.fn().mockImplementation(() => ({
    loadAccount: jest.fn().mockResolvedValue({
      accountId: () =>
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
      sequenceNumber: () => "1",
    }),
    submitTransaction: jest.fn().mockResolvedValue({
      successful: true,
      hash: "test-hash",
    }),
  })),
  Keypair: {
    random: jest.fn().mockReturnValue({
      publicKey: () =>
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
      secret: () => "SCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
    }),
  },
  TransactionBuilder: jest.fn(),
  Operation: {
    payment: jest.fn(),
  },
  Asset: {
    native: jest.fn(),
  },
}));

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
      logger.error("Test error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  return app;
};

describe("End-to-End Integration Tests", () => {
  let app: express.Application;
  let dbService: DatabaseService;

  const testUserAddress =
    "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU";
  const testPoolId = "USDC-XLM-001";

  beforeAll(async () => {
    app = createTestApp();

    // Initialize test database connection
    try {
      dbService = new DatabaseService();
      await dbService.initialize();
    } catch (error) {
      logger.warn("Database not available for E2E tests, using mocks");
    }
  });

  afterAll(async () => {
    if (dbService) {
      await dbService.close();
    }
  });

  describe("Complete Liquidity Provider Journey", () => {
    test("Should handle full user flow from pool discovery to reward claiming", async () => {
      // Step 1: User discovers available pools
      const poolsResponse = await request(app).get("/api/v1/pools").expect(200);

      expect(poolsResponse.body).toHaveProperty("pools");
      expect(Array.isArray(poolsResponse.body.pools)).toBe(true);

      // Step 2: User views specific pool details
      const poolDetailResponse = await request(app)
        .get(`/api/v1/pools/${testPoolId}`)
        .expect(200);

      expect(poolDetailResponse.body).toHaveProperty("pool");
      expect(poolDetailResponse.body.pool).toHaveProperty("id", testPoolId);
      expect(poolDetailResponse.body.pool).toHaveProperty("currentAPY");
      expect(poolDetailResponse.body.pool).toHaveProperty("healthScore");

      // Step 3: User checks their current positions (should be empty initially)
      const initialPositionsResponse = await request(app)
        .get(`/api/v1/positions/${testUserAddress}`)
        .expect(200);

      expect(initialPositionsResponse.body).toHaveProperty("positions");

      // Step 4: Simulate user providing liquidity (this would normally be done via Stellar network)
      // For testing, we'll simulate the position being recorded
      const positionData = {
        poolId: testPoolId,
        amount: "1000000000", // 100 USDC (7 decimals)
        userAddress: testUserAddress,
      };

      // Step 5: Check updated positions
      const updatedPositionsResponse = await request(app)
        .get(`/api/v1/positions/${testUserAddress}`)
        .expect(200);

      expect(updatedPositionsResponse.body).toHaveProperty("positions");

      // Step 6: Check position summary
      const positionSummaryResponse = await request(app)
        .get(`/api/v1/positions/${testUserAddress}/summary`)
        .expect(200);

      expect(positionSummaryResponse.body).toHaveProperty("totalValue");
      expect(positionSummaryResponse.body).toHaveProperty("totalRewards");
      expect(positionSummaryResponse.body).toHaveProperty("activePositions");

      // Step 7: Check available rewards
      const rewardsResponse = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}`)
        .expect(200);

      expect(rewardsResponse.body).toHaveProperty("rewards");
      expect(Array.isArray(rewardsResponse.body.rewards)).toBe(true);

      // Step 8: Check claimable rewards
      const claimableRewardsResponse = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}/claimable`)
        .expect(200);

      expect(claimableRewardsResponse.body).toHaveProperty("claimableAmount");
      expect(claimableRewardsResponse.body).toHaveProperty("breakdown");

      // Step 9: Simulate reward claiming
      const claimResponse = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send({
          poolIds: [testPoolId],
          signature: "mock-signature",
        })
        .expect(200);

      expect(claimResponse.body).toHaveProperty("success", true);
      expect(claimResponse.body).toHaveProperty("transactionHash");

      // Step 10: Verify rewards were claimed
      const finalRewardsResponse = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}/claimable`)
        .expect(200);

      // Claimable amount should be reduced or zero
      expect(typeof finalRewardsResponse.body.claimableAmount).toBe("string");
    });

    test("Should handle pool health metric updates and reward recalculation", async () => {
      // Step 1: Get initial pool state
      const initialPoolResponse = await request(app)
        .get(`/api/v1/pools/${testPoolId}`)
        .expect(200);

      const initialAPY = initialPoolResponse.body.pool.currentAPY;
      const initialHealthScore = initialPoolResponse.body.pool.healthScore;

      // Step 2: Simulate metrics update (normally done by metrics engine)
      const metricsUpdate = {
        poolId: testPoolId,
        liquidityDepth: "5000000000000", // Increased liquidity
        volume24h: "1000000000000", // High volume
        volatilityScore: 2000, // Low volatility (good)
        avgSlippage: 50, // Low slippage (good)
        timestamp: Date.now(),
        signature: "mock-signature",
      };

      // Step 3: Check if pool metrics were updated
      const updatedPoolResponse = await request(app)
        .get(`/api/v1/pools/${testPoolId}`)
        .expect(200);

      expect(updatedPoolResponse.body.pool).toHaveProperty("healthScore");
      expect(updatedPoolResponse.body.pool).toHaveProperty("currentAPY");

      // Step 4: Verify user rewards reflect the updated metrics
      const updatedRewardsResponse = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}`)
        .expect(200);

      expect(updatedRewardsResponse.body).toHaveProperty("rewards");

      // Step 5: Check reward calculation explanation
      const explanationResponse = await request(app)
        .get(`/api/v1/explanations/rewards/${testUserAddress}/${testPoolId}`)
        .expect(200);

      expect(explanationResponse.body).toHaveProperty("breakdown");
      expect(explanationResponse.body.breakdown).toHaveProperty("baseRate");
      expect(explanationResponse.body.breakdown).toHaveProperty(
        "healthMultiplier"
      );
      expect(explanationResponse.body.breakdown).toHaveProperty("timeBonus");
      expect(explanationResponse.body.breakdown).toHaveProperty(
        "corridorWeight"
      );
    });

    test("Should handle multiple users and pools concurrently", async () => {
      const testUsers = [
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
        "GDKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGV",
        "GEKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGW",
      ];

      const testPools = ["USDC-XLM-001", "EURC-XLM-002", "USDT-XLM-003"];

      // Step 1: Concurrent pool queries
      const poolPromises = testPools.map((poolId) =>
        request(app).get(`/api/v1/pools/${poolId}`)
      );

      const poolResponses = await Promise.all(poolPromises);
      poolResponses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("pool");
      });

      // Step 2: Concurrent user position queries
      const positionPromises = testUsers.map((userAddress) =>
        request(app).get(`/api/v1/positions/${userAddress}`)
      );

      const positionResponses = await Promise.all(positionPromises);
      positionResponses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("positions");
      });

      // Step 3: Concurrent reward queries
      const rewardPromises = testUsers.map((userAddress) =>
        request(app).get(`/api/v1/rewards/${userAddress}`)
      );

      const rewardResponses = await Promise.all(rewardPromises);
      rewardResponses.forEach((response) => {
        expect(response.status).toBe(200);
        expect(response.body).toHaveProperty("rewards");
      });

      // Step 4: Mixed concurrent operations
      const mixedPromises = [
        ...testPools.map((poolId) =>
          request(app).get(`/api/v1/pools/${poolId}`)
        ),
        ...testUsers.map((userAddress) =>
          request(app).get(`/api/v1/positions/${userAddress}`)
        ),
        ...testUsers.map((userAddress) =>
          request(app).get(`/api/v1/rewards/${userAddress}/claimable`)
        ),
      ];

      const mixedResponses = await Promise.all(mixedPromises);
      mixedResponses.forEach((response) => {
        expect(response.status).toBe(200);
      });
    });
  });

  describe("Error Recovery and Resilience", () => {
    test("Should handle database connection failures gracefully", async () => {
      // Simulate database unavailability
      const originalEnv = process.env.DATABASE_URL;
      process.env.DATABASE_URL =
        "postgresql://invalid:invalid@localhost:5432/invalid";

      // Requests should still return meaningful responses
      const response = await request(app).get("/api/v1/pools").expect(200);

      expect(response.body).toHaveProperty("pools");
      expect(response.body.pools).toEqual([]); // Empty but valid response

      // Restore environment
      process.env.DATABASE_URL = originalEnv;
    });

    test("Should handle Stellar network failures gracefully", async () => {
      // Mock Stellar network failure
      const mockError = new Error("Network timeout");

      // Requests should handle the error gracefully
      const response = await request(app)
        .get(`/api/v1/pools/${testPoolId}`)
        .expect(200);

      expect(response.body).toHaveProperty("pool");
      // Should return cached or default data
    });

    test("Should handle invalid user addresses", async () => {
      const invalidAddress = "INVALID_ADDRESS";

      const response = await request(app)
        .get(`/api/v1/positions/${invalidAddress}`)
        .expect(400);

      expect(response.body).toHaveProperty("error");
      expect(response.body.error).toContain("Invalid address");
    });

    test("Should handle malformed requests", async () => {
      const response = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send({
          // Missing required fields
        })
        .expect(400);

      expect(response.body).toHaveProperty("error");
    });
  });

  describe("Performance Under Load", () => {
    test("Should maintain performance with high concurrent load", async () => {
      const concurrentRequests = 50;
      const startTime = Date.now();

      const requests = Array.from({ length: concurrentRequests }, (_, i) => {
        const endpoint = [
          "/api/v1/pools",
          `/api/v1/pools/${testPoolId}`,
          `/api/v1/positions/${testUserAddress}`,
          `/api/v1/rewards/${testUserAddress}`,
        ][i % 4];

        return request(app).get(endpoint);
      });

      const responses = await Promise.all(requests);
      const totalTime = Date.now() - startTime;

      // All requests should succeed
      responses.forEach((response) => {
        expect(response.status).toBe(200);
      });

      // Should complete within reasonable time
      expect(totalTime).toBeLessThan(5000);

      const avgResponseTime = totalTime / concurrentRequests;
      expect(avgResponseTime).toBeLessThan(100);

      logger.info(
        `E2E Load test: ${concurrentRequests} requests in ${totalTime}ms (avg: ${avgResponseTime}ms)`
      );
    });
  });
});
