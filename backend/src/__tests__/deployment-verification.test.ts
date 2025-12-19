/**
 * Deployment Verification Tests
 * Tests for deployment and configuration management functionality
 */

import request from "supertest";
import { Express } from "express";
import app from "../index";
import { db } from "../config/database";
import fs from "fs/promises";
import path from "path";

describe("Deployment Verification", () => {
  beforeAll(async () => {
    await db.initialize();
  });

  afterAll(async () => {
    await db.close();
  });

  describe("GET /api/v1/deployment/status", () => {
    it("should return deployment status", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/status")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("deployment");
      expect(response.body.data).toHaveProperty("upgrade");
      expect(response.body.data).toHaveProperty("timestamp");
    });
  });

  describe("GET /api/v1/deployment/contracts", () => {
    it("should return contract information", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/contracts")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");
      expect(response.body.data).toHaveProperty("contracts");
      expect(response.body.data).toHaveProperty("network");
      expect(response.body.data).toHaveProperty("verified");
    });

    it("should include contract addresses if configured", async () => {
      // Set environment variables for test
      const originalIncentiveManager = process.env.INCENTIVE_MANAGER_CONTRACT;
      const originalGovernanceConfig = process.env.GOVERNANCE_CONFIG_CONTRACT;

      process.env.INCENTIVE_MANAGER_CONTRACT =
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R";
      process.env.GOVERNANCE_CONFIG_CONTRACT =
        "CBQHNAXSI55GX2GN6D67GK7BHKQKQNWYHGZKS2OQHYQD5OV6GCKQJPDD";

      const response = await request(app)
        .get("/api/v1/deployment/contracts")
        .expect(200);

      expect(response.body.data.contracts.incentiveManager).toBe(
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R"
      );
      expect(response.body.data.contracts.governanceConfig).toBe(
        "CBQHNAXSI55GX2GN6D67GK7BHKQKQNWYHGZKS2OQHYQD5OV6GCKQJPDD"
      );

      // Restore original values
      if (originalIncentiveManager) {
        process.env.INCENTIVE_MANAGER_CONTRACT = originalIncentiveManager;
      } else {
        delete process.env.INCENTIVE_MANAGER_CONTRACT;
      }

      if (originalGovernanceConfig) {
        process.env.GOVERNANCE_CONFIG_CONTRACT = originalGovernanceConfig;
      } else {
        delete process.env.GOVERNANCE_CONFIG_CONTRACT;
      }
    });
  });

  describe("GET /api/v1/deployment/configuration", () => {
    it("should return current configuration", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/configuration")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");

      const config = response.body.data;
      expect(config).toHaveProperty("environment");
      expect(config).toHaveProperty("database");
      expect(config).toHaveProperty("stellar");
      expect(config).toHaveProperty("api");
      expect(config).toHaveProperty("metrics");
      expect(config).toHaveProperty("contracts");
    });

    it("should redact sensitive information", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/configuration")
        .expect(200);

      const config = response.body.data;

      // Database URL should be redacted if present
      if (config.database.url) {
        expect(config.database.url).toBe("[REDACTED]");
      }

      // JWT secret should show configuration status only
      expect(config.api.jwtSecret).toMatch(/^\[.*\]$/);

      // Signing key should show configuration status only
      expect(config.metrics.signingKey).toMatch(/^\[.*\]$/);
    });
  });

  describe("POST /api/v1/deployment/verify", () => {
    it("should verify deployment integrity", async () => {
      const response = await request(app)
        .post("/api/v1/deployment/verify")
        .expect((res) => {
          // Accept both 200 (success) and 500 (verification failed)
          expect([200, 500]).toContain(res.status);
        });

      expect(response.body).toHaveProperty("status");
      expect(response.body).toHaveProperty("data");

      const verification = response.body.data;
      expect(verification).toHaveProperty("success");
      expect(verification).toHaveProperty("checks");
      expect(verification).toHaveProperty("errors");
      expect(verification).toHaveProperty("warnings");

      expect(Array.isArray(verification.checks)).toBe(true);
      expect(Array.isArray(verification.errors)).toBe(true);
      expect(Array.isArray(verification.warnings)).toBe(true);
    });

    it("should include database connectivity check", async () => {
      const response = await request(app).post("/api/v1/deployment/verify");

      const verification = response.body.data;
      const dbCheck = verification.checks.find(
        (check: any) => check.name === "Database Connectivity"
      );

      expect(dbCheck).toBeDefined();
      expect(dbCheck).toHaveProperty("status");
      expect(dbCheck).toHaveProperty("details");
    });

    it("should include environment variables check", async () => {
      const response = await request(app).post("/api/v1/deployment/verify");

      const verification = response.body.data;
      const envCheck = verification.checks.find(
        (check: any) => check.name === "Environment Variables"
      );

      expect(envCheck).toBeDefined();
      expect(envCheck).toHaveProperty("status");
    });
  });

  describe("GET /api/v1/deployment/environment", () => {
    it("should return environment information", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/environment")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");

      const envInfo = response.body.data;
      expect(envInfo).toHaveProperty("nodeVersion");
      expect(envInfo).toHaveProperty("platform");
      expect(envInfo).toHaveProperty("architecture");
      expect(envInfo).toHaveProperty("uptime");
      expect(envInfo).toHaveProperty("memoryUsage");
      expect(envInfo).toHaveProperty("environment");
      expect(envInfo).toHaveProperty("workingDirectory");
      expect(envInfo).toHaveProperty("timestamp");
    });
  });

  describe("GET /api/v1/deployment/network-status", () => {
    it("should return network connectivity status", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/network-status")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");

      const networkStatus = response.body.data;
      expect(networkStatus).toHaveProperty("horizon");
      expect(networkStatus).toHaveProperty("soroban");

      // Each network endpoint should have status information
      Object.values(networkStatus).forEach((endpoint: any) => {
        expect(endpoint).toHaveProperty("status");
        expect(endpoint).toHaveProperty("url");
        expect(endpoint).toHaveProperty("timestamp");
      });
    });
  });

  describe("POST /api/v1/deployment/smoke-test", () => {
    it("should handle smoke test request", async () => {
      const response = await request(app)
        .post("/api/v1/deployment/smoke-test")
        .send({ environment: "testnet" })
        .expect((res) => {
          // Accept both success and error responses
          expect([200, 500]).toContain(res.status);
        });

      expect(response.body).toHaveProperty("status");
      expect(response.body).toHaveProperty("data");

      if (response.body.status === "success") {
        const smokeTest = response.body.data;
        expect(smokeTest).toHaveProperty("success");
        expect(smokeTest).toHaveProperty("environment");
        expect(smokeTest).toHaveProperty("timestamp");
      }
    });

    it("should use default environment if not specified", async () => {
      const response = await request(app)
        .post("/api/v1/deployment/smoke-test")
        .send({});

      expect(response.body).toHaveProperty("data");

      if (response.body.status === "success") {
        expect(response.body.data.environment).toBeDefined();
      }
    });
  });

  describe("GET /api/v1/deployment/upgrade-history", () => {
    it("should return upgrade history", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/upgrade-history")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");

      const upgradeHistory = response.body.data;
      expect(upgradeHistory).toHaveProperty("history");
      expect(upgradeHistory).toHaveProperty("totalUpgrades");
      expect(Array.isArray(upgradeHistory.history)).toBe(true);
      expect(typeof upgradeHistory.totalUpgrades).toBe("number");
    });
  });

  describe("POST /api/v1/deployment/backup-config", () => {
    it("should create configuration backup", async () => {
      const response = await request(app)
        .post("/api/v1/deployment/backup-config")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");

      const backup = response.body.data;
      expect(backup).toHaveProperty("success", true);
      expect(backup).toHaveProperty("backupPath");
      expect(backup).toHaveProperty("timestamp");
      expect(backup).toHaveProperty("backedUpFiles");
      expect(Array.isArray(backup.backedUpFiles)).toBe(true);
    });
  });

  describe("GET /api/v1/deployment/system-info", () => {
    it("should return comprehensive system information", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/system-info")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      expect(response.body).toHaveProperty("data");

      const systemInfo = response.body.data;
      expect(systemInfo).toHaveProperty("deployment");
      expect(systemInfo).toHaveProperty("contracts");
      expect(systemInfo).toHaveProperty("configuration");
      expect(systemInfo).toHaveProperty("environment");
      expect(systemInfo).toHaveProperty("network");
      expect(systemInfo).toHaveProperty("timestamp");
    });
  });

  describe("Error Handling", () => {
    it("should handle missing deployment state gracefully", async () => {
      // This test verifies that the API doesn't crash when deployment state is missing
      const response = await request(app)
        .get("/api/v1/deployment/status")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");
      // Should return empty objects for missing state files
    });

    it("should handle network connectivity issues gracefully", async () => {
      // Mock network failure by setting invalid URLs
      const originalHorizonUrl = process.env.HORIZON_URL;
      const originalSorobanUrl = process.env.SOROBAN_RPC_URL;

      process.env.HORIZON_URL = "https://invalid-horizon-url.example.com";
      process.env.SOROBAN_RPC_URL = "https://invalid-soroban-url.example.com";

      const response = await request(app)
        .get("/api/v1/deployment/network-status")
        .expect(200);

      expect(response.body).toHaveProperty("status", "success");

      const networkStatus = response.body.data;
      expect(networkStatus.horizon.status).toBe("unhealthy");
      expect(networkStatus.soroban.status).toBe("unhealthy");

      // Restore original values
      if (originalHorizonUrl) {
        process.env.HORIZON_URL = originalHorizonUrl;
      } else {
        delete process.env.HORIZON_URL;
      }

      if (originalSorobanUrl) {
        process.env.SOROBAN_RPC_URL = originalSorobanUrl;
      } else {
        delete process.env.SOROBAN_RPC_URL;
      }
    });
  });

  describe("Security", () => {
    it("should not expose sensitive configuration values", async () => {
      const response = await request(app)
        .get("/api/v1/deployment/configuration")
        .expect(200);

      const config = response.body.data;

      // Ensure sensitive values are not exposed
      expect(config.database.url).not.toMatch(/password/i);
      expect(config.api.jwtSecret).not.toMatch(/^[a-zA-Z0-9]/); // Should be [CONFIGURED] or [NOT_CONFIGURED]
      expect(config.metrics.signingKey).not.toMatch(/^[a-zA-Z0-9]/); // Should be [CONFIGURED] or [NOT_CONFIGURED]
    });

    it("should validate contract address formats", async () => {
      // Set invalid contract addresses
      const originalIncentiveManager = process.env.INCENTIVE_MANAGER_CONTRACT;
      const originalGovernanceConfig = process.env.GOVERNANCE_CONFIG_CONTRACT;

      process.env.INCENTIVE_MANAGER_CONTRACT = "invalid-address";
      process.env.GOVERNANCE_CONFIG_CONTRACT = "also-invalid";

      const response = await request(app)
        .post("/api/v1/deployment/verify")
        .expect(500); // Should fail verification

      const verification = response.body.data;
      expect(verification.success).toBe(false);
      expect(verification.errors).toContain("Contract verification failed");

      // Restore original values
      if (originalIncentiveManager) {
        process.env.INCENTIVE_MANAGER_CONTRACT = originalIncentiveManager;
      } else {
        delete process.env.INCENTIVE_MANAGER_CONTRACT;
      }

      if (originalGovernanceConfig) {
        process.env.GOVERNANCE_CONFIG_CONTRACT = originalGovernanceConfig;
      } else {
        delete process.env.GOVERNANCE_CONFIG_CONTRACT;
      }
    });
  });
});
