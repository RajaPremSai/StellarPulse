import { Router } from "express";
import Joi from "joi";
import { cacheMiddleware } from "../middleware/cache";
import { publicRateLimit } from "../middleware/rate-limiter";
import { validateRequest, schemas } from "../middleware/validation";
import { logger } from "../utils/logger";

const router = Router();

// Mock data for development - will be replaced with actual contract calls
const mockPools = [
  {
    id: "USDC-XLM-001",
    assetA: {
      code: "USDC",
      issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
    },
    assetB: { code: "XLM", issuer: "native" },
    currentAPY: 12.5,
    liquidityDepth: 1500000,
    volume24h: 250000,
    healthScore: 8500,
    corridorImportance: 9,
    baseRate: 500, // 5% base rate
    totalLiquidity: 1500000,
    activeProviders: 45,
    lastUpdate: new Date().toISOString(),
  },
  {
    id: "EURC-XLM-001",
    assetA: {
      code: "EURC",
      issuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
    },
    assetB: { code: "XLM", issuer: "native" },
    currentAPY: 15.2,
    liquidityDepth: 800000,
    volume24h: 180000,
    healthScore: 7800,
    corridorImportance: 8,
    baseRate: 600,
    totalLiquidity: 800000,
    activeProviders: 32,
    lastUpdate: new Date().toISOString(),
  },
];

// GET /api/v1/pools - Get pool rankings
router.get(
  "/",
  publicRateLimit,
  cacheMiddleware(60), // Cache for 1 minute
  validateRequest({
    query: Joi.object({
      ...schemas.pagination,
      sortBy: Joi.string()
        .valid("apy", "liquidity", "volume", "health")
        .default("apy"),
      sortOrder: schemas.sortOrder,
      minLiquidity: Joi.number().min(0).optional(),
      corridor: Joi.string().optional(),
    }),
  }),
  async (req, res) => {
    try {
      const {
        page: pageStr,
        limit: limitStr,
        sortBy,
        sortOrder,
        minLiquidity: minLiquidityStr,
        corridor,
      } = req.query as any;

      const page = parseInt(pageStr) || 1;
      const limit = parseInt(limitStr) || 20;
      const minLiquidity = minLiquidityStr
        ? parseFloat(minLiquidityStr)
        : undefined;

      let filteredPools = [...mockPools];

      // Apply filters
      if (minLiquidity) {
        filteredPools = filteredPools.filter(
          (pool) => pool.liquidityDepth >= minLiquidity
        );
      }

      if (corridor) {
        filteredPools = filteredPools.filter(
          (pool) =>
            pool.assetA.code.toLowerCase().includes(corridor.toLowerCase()) ||
            pool.assetB.code.toLowerCase().includes(corridor.toLowerCase())
        );
      }

      // Apply sorting
      filteredPools.sort((a, b) => {
        let aValue, bValue;
        switch (sortBy) {
          case "apy":
            aValue = a.currentAPY;
            bValue = b.currentAPY;
            break;
          case "liquidity":
            aValue = a.liquidityDepth;
            bValue = b.liquidityDepth;
            break;
          case "volume":
            aValue = a.volume24h;
            bValue = b.volume24h;
            break;
          case "health":
            aValue = a.healthScore;
            bValue = b.healthScore;
            break;
          default:
            aValue = a.currentAPY;
            bValue = b.currentAPY;
        }

        return sortOrder === "asc" ? aValue - bValue : bValue - aValue;
      });

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedPools = filteredPools.slice(startIndex, endIndex);

      const response = {
        pools: paginatedPools,
        pagination: {
          page: page.toString(),
          limit: limit.toString(),
          total: filteredPools.length,
          totalPages: Math.ceil(filteredPools.length / limit),
        },
        metadata: {
          sortBy,
          sortOrder,
          filters: { minLiquidity, corridor },
          timestamp: new Date().toISOString(),
        },
      };

      logger.info("Pool rankings requested", {
        page,
        limit,
        sortBy,
        resultCount: paginatedPools.length,
      });

      res.json(response);
    } catch (error) {
      logger.error("Error fetching pool rankings", { error });
      res.status(500).json({ error: "Failed to fetch pool rankings" });
    }
  }
);

// GET /api/v1/pools/:poolId - Get specific pool details
router.get(
  "/:poolId",
  publicRateLimit,
  cacheMiddleware(30), // Cache for 30 seconds
  validateRequest({
    params: Joi.object({
      poolId: schemas.poolId,
    }),
  }),
  async (req, res) => {
    try {
      const { poolId } = req.params;

      const pool = mockPools.find((p) => p.id === poolId);
      if (!pool) {
        return res.status(404).json({ error: "Pool not found" });
      }

      // Add additional details for single pool view
      const poolDetails = {
        ...pool,
        metrics: {
          healthScore: pool.healthScore,
          liquidityDepth: pool.liquidityDepth,
          volume24h: pool.volume24h,
          volatility: 150, // Mock volatility score
          avgSlippage: 25, // Mock average slippage in basis points
        },
        incentiveBreakdown: {
          baseRate: pool.baseRate,
          corridorMultiplier: pool.corridorImportance / 5,
          healthMultiplier: pool.healthScore / 5000,
          currentAPY: pool.currentAPY,
        },
        recentActivity: [
          {
            type: "liquidity_added",
            amount: 50000,
            timestamp: new Date(Date.now() - 3600000).toISOString(),
          },
          {
            type: "trade",
            volume: 25000,
            timestamp: new Date(Date.now() - 1800000).toISOString(),
          },
        ],
      };

      logger.info("Pool details requested", { poolId });
      return res.json(poolDetails);
    } catch (error) {
      logger.error("Error fetching pool details", {
        error,
        poolId: req.params.poolId,
      });
      return res.status(500).json({ error: "Failed to fetch pool details" });
    }
  }
);

// GET /api/v1/pools/:poolId/metrics - Get pool health metrics
router.get(
  "/:poolId/metrics",
  publicRateLimit,
  cacheMiddleware(30),
  validateRequest({
    params: Joi.object({
      poolId: schemas.poolId,
    }),
    query: Joi.object({
      timeframe: Joi.string().valid("1h", "24h", "7d", "30d").default("24h"),
    }),
  }),
  async (req, res) => {
    try {
      const { poolId } = req.params;
      const { timeframe } = req.query as any;

      const pool = mockPools.find((p) => p.id === poolId);
      if (!pool) {
        return res.status(404).json({ error: "Pool not found" });
      }

      // Mock historical metrics data
      const metrics = {
        poolId,
        timeframe,
        current: {
          healthScore: pool.healthScore,
          liquidityDepth: pool.liquidityDepth,
          volume24h: pool.volume24h,
          volatility: 150,
          avgSlippage: 25,
        },
        historical: Array.from({ length: 24 }, (_, i) => ({
          timestamp: new Date(Date.now() - i * 3600000).toISOString(),
          healthScore: pool.healthScore + Math.random() * 1000 - 500,
          liquidityDepth: pool.liquidityDepth + Math.random() * 200000 - 100000,
          volume: Math.random() * 50000,
        })).reverse(),
      };

      logger.info("Pool metrics requested", { poolId, timeframe });
      return res.json(metrics);
    } catch (error) {
      logger.error("Error fetching pool metrics", {
        error,
        poolId: req.params.poolId,
      });
      return res.status(500).json({ error: "Failed to fetch pool metrics" });
    }
  }
);

export default router;
