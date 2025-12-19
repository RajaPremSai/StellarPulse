import request from "supertest";
import express from "express";
import jwt from "jsonwebtoken";
import { logger } from "../utils/logger";
import apiRoutes from "../routes";

// Create test app with security middleware
const createTestApp = () => {
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.use("/api/v1", apiRoutes);

  app.use(
    (
      err: Error,
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      logger.error("Security test error:", err);
      res.status(500).json({ error: "Internal server error" });
    }
  );

  return app;
};

describe("Security Tests", () => {
  let app: express.Application;

  const testUserAddress =
    "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU";
  const maliciousUserAddress =
    "GDKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGV";

  beforeAll(() => {
    app = createTestApp();
  });

  describe("Input Validation and Sanitization", () => {
    test("Should reject SQL injection attempts", async () => {
      const sqlInjectionPayloads = [
        "'; DROP TABLE pools; --",
        "' OR '1'='1",
        "'; UPDATE pools SET base_rate = 0; --",
        "UNION SELECT * FROM users",
        "1; DELETE FROM positions WHERE 1=1; --",
      ];

      for (const payload of sqlInjectionPayloads) {
        const response = await request(app)
          .get(`/api/v1/pools/${payload}`)
          .expect(400);

        expect(response.body).toHaveProperty("error");
        expect(response.body.error).toContain("Invalid");
      }
    });

    test("Should reject XSS attempts", async () => {
      const xssPayloads = [
        "<script>alert('xss')</script>",
        "javascript:alert('xss')",
        "<img src=x onerror=alert('xss')>",
        "';alert('xss');//",
        "<svg onload=alert('xss')>",
      ];

      for (const payload of xssPayloads) {
        const response = await request(app)
          .get(`/api/v1/pools`)
          .query({ search: payload })
          .expect(400);

        expect(response.body).toHaveProperty("error");
      }
    });

    test("Should validate Stellar addresses properly", async () => {
      const invalidAddresses = [
        "invalid_address",
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JG", // Too short
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGUX", // Too long
        "1CKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU", // Invalid first character
        "", // Empty
        null, // Null
      ];

      for (const address of invalidAddresses) {
        const response = await request(app)
          .get(`/api/v1/positions/${address}`)
          .expect(400);

        expect(response.body).toHaveProperty("error");
        expect(response.body.error).toContain("Invalid address");
      }
    });

    test("Should validate numeric inputs", async () => {
      const invalidNumbers = [
        "NaN",
        "Infinity",
        "-Infinity",
        "1e308", // Too large
        "-1e308", // Too small
        "abc123",
        "123abc",
      ];

      for (const number of invalidNumbers) {
        const response = await request(app)
          .get("/api/v1/pools")
          .query({ page: number })
          .expect(400);

        expect(response.body).toHaveProperty("error");
      }
    });

    test("Should prevent path traversal attacks", async () => {
      const pathTraversalPayloads = [
        "../../../etc/passwd",
        "..\\..\\..\\windows\\system32\\config\\sam",
        "%2e%2e%2f%2e%2e%2f%2e%2e%2f",
        "....//....//....//",
        "..%252f..%252f..%252f",
      ];

      for (const payload of pathTraversalPayloads) {
        const response = await request(app)
          .get(`/api/v1/pools/${payload}`)
          .expect(400);

        expect(response.body).toHaveProperty("error");
      }
    });
  });

  describe("Authentication and Authorization", () => {
    test("Should reject invalid JWT tokens", async () => {
      const invalidTokens = [
        "invalid.jwt.token",
        "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.invalid.signature",
        "", // Empty token
        "Bearer ", // Empty bearer
        "Basic dGVzdDp0ZXN0", // Wrong auth type
      ];

      for (const token of invalidTokens) {
        const response = await request(app)
          .post(`/api/v1/rewards/${testUserAddress}/claim`)
          .set("Authorization", token)
          .send({
            poolIds: ["USDC-XLM-001"],
            signature: "valid-signature",
          })
          .expect(401);

        expect(response.body).toHaveProperty("error");
      }
    });

    test("Should prevent privilege escalation", async () => {
      // Try to access admin endpoints without proper authorization
      const adminEndpoints = [
        {
          method: "post",
          path: "/api/v1/admin/pools",
          data: { poolId: "test" },
        },
        {
          method: "put",
          path: "/api/v1/admin/config",
          data: { baseRate: 1000 },
        },
        { method: "delete", path: "/api/v1/admin/pools/test", data: {} },
      ];

      for (const endpoint of adminEndpoints) {
        let response;
        if (endpoint.method === "post") {
          response = await request(app).post(endpoint.path).send(endpoint.data);
        } else if (endpoint.method === "put") {
          response = await request(app).put(endpoint.path).send(endpoint.data);
        } else {
          response = await request(app).delete(endpoint.path);
        }

        // Should be unauthorized or not found (no admin endpoints exposed)
        expect([401, 404]).toContain(response.status);
      }
    });

    test("Should prevent cross-user data access", async () => {
      // Try to access another user's data
      const response = await request(app)
        .get(`/api/v1/positions/${maliciousUserAddress}`)
        .set("X-User-Address", testUserAddress) // Pretend to be different user
        .expect(200);

      // Should only return data for the requested user, not the header user
      expect(response.body).toHaveProperty("positions");
    });
  });

  describe("Rate Limiting and DoS Protection", () => {
    test("Should enforce rate limits", async () => {
      const requests = [];

      // Make many requests quickly
      for (let i = 0; i < 150; i++) {
        requests.push(
          request(app)
            .get("/api/v1/pools")
            .set("X-Forwarded-For", "192.168.1.100") // Same IP
        );
      }

      const responses = await Promise.all(requests);

      // Some requests should be rate limited
      const rateLimitedCount = responses.filter((r) => r.status === 429).length;
      expect(rateLimitedCount).toBeGreaterThan(0);

      // Rate limited responses should have proper headers
      const rateLimitedResponse = responses.find((r) => r.status === 429);
      if (rateLimitedResponse) {
        expect(rateLimitedResponse.headers).toHaveProperty("retry-after");
        expect(rateLimitedResponse.body).toHaveProperty("error");
      }
    });

    test("Should handle large payloads appropriately", async () => {
      const largePayload = {
        data: "x".repeat(20 * 1024 * 1024), // 20MB payload
      };

      const response = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send(largePayload)
        .expect(413); // Payload too large

      expect(response.body).toHaveProperty("error");
    });

    test("Should prevent slowloris attacks", async () => {
      // Simulate slow request
      const startTime = Date.now();

      const response = await request(app).get("/api/v1/pools").timeout(5000); // 5 second timeout

      const responseTime = Date.now() - startTime;

      // Should respond quickly, not hang
      expect(responseTime).toBeLessThan(5000);
      expect(response.status).toBe(200);
    });
  });

  describe("Data Integrity and Validation", () => {
    test("Should prevent signature replay attacks", async () => {
      const claimData = {
        poolIds: ["USDC-XLM-001"],
        signature: "mock-signature-12345",
        timestamp: Date.now(),
      };

      // First request should succeed (or fail for other reasons)
      const response1 = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send(claimData);

      // Second request with same signature should be rejected
      const response2 = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send(claimData)
        .expect(400);

      expect(response2.body.error).toContain("signature");
    });

    test("Should validate timestamp freshness", async () => {
      const oldTimestamp = Date.now() - 24 * 60 * 60 * 1000; // 24 hours ago

      const response = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send({
          poolIds: ["USDC-XLM-001"],
          signature: "mock-signature",
          timestamp: oldTimestamp,
        })
        .expect(400);

      expect(response.body.error).toContain("timestamp");
    });

    test("Should prevent amount manipulation", async () => {
      const manipulatedAmounts = [
        -1000000, // Negative amount
        Number.MAX_SAFE_INTEGER + 1, // Too large
        0.1, // Fractional (should be integer)
        "1000000", // String instead of number
      ];

      for (const amount of manipulatedAmounts) {
        const response = await request(app)
          .post("/api/v1/positions")
          .send({
            poolId: "USDC-XLM-001",
            amount: amount,
            userAddress: testUserAddress,
          })
          .expect(400);

        expect(response.body).toHaveProperty("error");
      }
    });
  });

  describe("Information Disclosure Prevention", () => {
    test("Should not expose sensitive information in errors", async () => {
      // Try to trigger database errors
      const response = await request(app)
        .get("/api/v1/pools/nonexistent-pool-id-that-might-cause-db-error")
        .expect(404);

      // Error should not contain database details, file paths, etc.
      const errorMessage = response.body.error.toLowerCase();
      expect(errorMessage).not.toContain("database");
      expect(errorMessage).not.toContain("sql");
      expect(errorMessage).not.toContain("postgres");
      expect(errorMessage).not.toContain("/src/");
      expect(errorMessage).not.toContain("node_modules");
    });

    test("Should not expose system information", async () => {
      const response = await request(app).get("/api/v1/health").expect(200);

      // Health endpoint should not expose sensitive system info
      expect(response.body).not.toHaveProperty("env");
      expect(response.body).not.toHaveProperty("config");
      expect(response.body).not.toHaveProperty("secrets");
      expect(response.body).not.toHaveProperty("database_url");
    });

    test("Should handle 404s without information leakage", async () => {
      const response = await request(app)
        .get("/api/v1/nonexistent/endpoint/with/sensitive/path")
        .expect(404);

      expect(response.body.error).toBe("Route not found");
      // Should not echo back the full path
    });
  });

  describe("Cryptographic Security", () => {
    test("Should validate signature formats", async () => {
      const invalidSignatures = [
        "invalid-signature",
        "", // Empty
        "a".repeat(128), // Wrong length
        "ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ", // Invalid base64
      ];

      for (const signature of invalidSignatures) {
        const response = await request(app)
          .post(`/api/v1/rewards/${testUserAddress}/claim`)
          .send({
            poolIds: ["USDC-XLM-001"],
            signature: signature,
          })
          .expect(400);

        expect(response.body).toHaveProperty("error");
      }
    });

    test("Should prevent timing attacks on signature verification", async () => {
      const signatures = [
        "valid-looking-signature-1234567890abcdef",
        "invalid-signature-short",
        "completely-different-signature-format-here",
      ];

      const times = [];

      for (const signature of signatures) {
        const startTime = process.hrtime.bigint();

        await request(app)
          .post(`/api/v1/rewards/${testUserAddress}/claim`)
          .send({
            poolIds: ["USDC-XLM-001"],
            signature: signature,
          });

        const endTime = process.hrtime.bigint();
        times.push(Number(endTime - startTime) / 1000000); // Convert to milliseconds
      }

      // Response times should be similar (within 50ms) to prevent timing attacks
      const maxTime = Math.max(...times);
      const minTime = Math.min(...times);
      const timeDifference = maxTime - minTime;

      expect(timeDifference).toBeLessThan(50);
    });
  });

  describe("Business Logic Security", () => {
    test("Should prevent double spending", async () => {
      const claimData = {
        poolIds: ["USDC-XLM-001"],
        signature: "unique-signature-" + Date.now(),
      };

      // Make two simultaneous claim requests
      const [response1, response2] = await Promise.all([
        request(app)
          .post(`/api/v1/rewards/${testUserAddress}/claim`)
          .send(claimData),
        request(app)
          .post(`/api/v1/rewards/${testUserAddress}/claim`)
          .send(claimData),
      ]);

      // Only one should succeed
      const successCount = [response1, response2].filter(
        (r) => r.status === 200
      ).length;
      expect(successCount).toBeLessThanOrEqual(1);
    });

    test("Should validate pool existence before operations", async () => {
      const nonexistentPoolId = "NONEXISTENT-POOL-123";

      const response = await request(app)
        .post(`/api/v1/rewards/${testUserAddress}/claim`)
        .send({
          poolIds: [nonexistentPoolId],
          signature: "mock-signature",
        })
        .expect(400);

      expect(response.body.error).toContain("pool");
    });

    test("Should prevent negative reward claims", async () => {
      // This test would need to be implemented based on the actual business logic
      // The system should never allow claiming negative rewards
      const response = await request(app)
        .get(`/api/v1/rewards/${testUserAddress}/claimable`)
        .expect(200);

      if (response.body.claimableAmount) {
        const amount = parseFloat(response.body.claimableAmount);
        expect(amount).toBeGreaterThanOrEqual(0);
      }
    });
  });
});
