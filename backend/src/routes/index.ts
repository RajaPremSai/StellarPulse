import { Router } from "express";
import poolsRouter from "./pools";
import positionsRouter from "./positions";
import rewardsRouter from "./rewards";
import { createDeploymentRoutes } from "./deployment";
import { publicRateLimit } from "../middleware/rate-limiter";
import { cacheMiddleware } from "../middleware/cache";
import { logger } from "../utils/logger";

const router = Router();

// API health check
router.get("/health", publicRateLimit, (req, res) => {
  res.json({
    status: "OK",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

// API info endpoint
router.get("/", publicRateLimit, cacheMiddleware(300), (req, res) => {
  res.json({
    name: "Stellar Adaptive Liquidity Engine API",
    version: "1.0.0",
    description:
      "REST API for accessing pool rankings, user positions, and reward data",
    endpoints: {
      pools: "/api/v1/pools",
      positions: "/api/v1/positions",
      rewards: "/api/v1/rewards",
      deployment: "/api/v1/deployment",
    },
    documentation: "/api/v1/docs",
    timestamp: new Date().toISOString(),
  });
});

// Mount route modules
router.use("/pools", poolsRouter);
router.use("/positions", positionsRouter);
router.use("/rewards", rewardsRouter);
router.use("/deployment", createDeploymentRoutes());

// API documentation endpoint (mock)
router.get("/docs", publicRateLimit, cacheMiddleware(3600), (req, res) => {
  res.json({
    openapi: "3.0.0",
    info: {
      title: "Stellar Adaptive Liquidity Engine API",
      version: "1.0.0",
      description: "API for managing liquidity incentives on Stellar",
    },
    servers: [
      {
        url: `${req.protocol}://${req.get("host")}/api/v1`,
        description: "Current server",
      },
    ],
    paths: {
      "/pools": {
        get: {
          summary: "Get pool rankings",
          parameters: [
            {
              name: "page",
              in: "query",
              schema: { type: "integer", minimum: 1 },
            },
            {
              name: "limit",
              in: "query",
              schema: { type: "integer", minimum: 1, maximum: 100 },
            },
            {
              name: "sortBy",
              in: "query",
              schema: {
                type: "string",
                enum: ["apy", "liquidity", "volume", "health"],
              },
            },
            {
              name: "sortOrder",
              in: "query",
              schema: { type: "string", enum: ["asc", "desc"] },
            },
          ],
        },
      },
      "/positions/{userAddress}": {
        get: {
          summary: "Get user positions",
          parameters: [
            {
              name: "userAddress",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
        },
      },
      "/rewards/{userAddress}": {
        get: {
          summary: "Get user rewards",
          parameters: [
            {
              name: "userAddress",
              in: "path",
              required: true,
              schema: { type: "string" },
            },
          ],
        },
      },
    },
  });
});

// Statistics endpoint
router.get("/stats", publicRateLimit, cacheMiddleware(60), async (req, res) => {
  try {
    // Mock system statistics
    const stats = {
      system: {
        totalPools: 2,
        totalLiquidity: 2300000,
        totalVolume24h: 430000,
        totalRewardsDistributed: 125000,
        activeProviders: 77,
      },
      performance: {
        averageResponseTime: Math.random() * 100 + 50,
        cacheHitRate: Math.random() * 0.3 + 0.7,
        requestsPerMinute: Math.random() * 100 + 200,
        errorRate: Math.random() * 0.01,
      },
      network: {
        stellarNetworkStatus: "healthy",
        lastBlockTime: new Date(Date.now() - 5000).toISOString(),
        contractsDeployed: 2,
        lastMetricUpdate: new Date(Date.now() - 30000).toISOString(),
      },
      timestamp: new Date().toISOString(),
    };

    logger.info("System stats requested");
    res.json(stats);
  } catch (error) {
    logger.error("Error fetching system stats", { error });
    res.status(500).json({ error: "Failed to fetch system statistics" });
  }
});

export default router;
