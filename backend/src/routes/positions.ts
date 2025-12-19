import { Router } from "express";
import Joi from "joi";
import { cacheMiddleware } from "../middleware/cache";
import { authRateLimit } from "../middleware/rate-limiter";
import { optionalAuth, AuthenticatedRequest } from "../middleware/auth";
import { validateRequest, schemas } from "../middleware/validation";
import { logger } from "../utils/logger";

const router = Router();

// Mock user positions data
const mockPositions = new Map([
  [
    "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
    [
      {
        id: "pos-001",
        poolId: "USDC-XLM-001",
        userAddress: "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
        amount: 100000,
        entryTime: new Date(Date.now() - 7 * 24 * 3600000).toISOString(),
        lastClaim: new Date(Date.now() - 24 * 3600000).toISOString(),
        accumulatedRewards: 1250,
        timeWeightedScore: 8500,
        currentAPY: 12.5,
        projectedDailyRewards: 34.25,
        status: "active",
      },
      {
        id: "pos-002",
        poolId: "EURC-XLM-001",
        userAddress: "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
        amount: 50000,
        entryTime: new Date(Date.now() - 3 * 24 * 3600000).toISOString(),
        lastClaim: new Date(Date.now() - 12 * 3600000).toISOString(),
        accumulatedRewards: 285,
        timeWeightedScore: 6200,
        currentAPY: 15.2,
        projectedDailyRewards: 20.82,
        status: "active",
      },
    ],
  ],
]);

// GET /api/v1/positions/:userAddress/summary - Get user position summary
router.get(
  "/:userAddress/summary",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(60),
  validateRequest({
    params: Joi.object({
      userAddress: schemas.stellarAddress,
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { userAddress } = req.params;

      // Check authorization
      if (req.user && req.user.address !== userAddress) {
        return res.status(403).json({
          error: "Access denied. You can only view your own positions.",
        });
      }

      // For testing/demo purposes, allow access without authentication

      const userPositions = mockPositions.get(userAddress) || [];
      const activePositions = userPositions.filter(
        (pos) => pos.status === "active"
      );

      const summary = {
        overview: {
          totalActivePositions: activePositions.length,
          totalLiquidityProvided: activePositions.reduce(
            (sum, pos) => sum + pos.amount,
            0
          ),
          totalUnclaimedRewards: activePositions.reduce(
            (sum, pos) => sum + pos.accumulatedRewards,
            0
          ),
          projectedDailyIncome: activePositions.reduce(
            (sum, pos) => sum + pos.projectedDailyRewards,
            0
          ),
          weightedAverageAPY:
            activePositions.length > 0
              ? activePositions.reduce(
                  (sum, pos) => sum + pos.currentAPY * pos.amount,
                  0
                ) / activePositions.reduce((sum, pos) => sum + pos.amount, 0)
              : 0,
        },
        performance: {
          totalRewardsEarned: userPositions.reduce(
            (sum, pos) => sum + pos.accumulatedRewards,
            0
          ),
          averagePositionAge:
            activePositions.length > 0
              ? activePositions.reduce((sum, pos) => {
                  const days =
                    (Date.now() - new Date(pos.entryTime).getTime()) /
                    (24 * 3600000);
                  return sum + days;
                }, 0) / activePositions.length
              : 0,
          bestPerformingPool:
            activePositions.length > 0
              ? activePositions.reduce((best, pos) =>
                  pos.currentAPY > best.currentAPY ? pos : best
                )
              : null,
        },
        distribution: activePositions.map((pos) => ({
          poolId: pos.poolId,
          amount: pos.amount,
          percentage:
            activePositions.reduce((sum, p) => sum + p.amount, 0) > 0
              ? (pos.amount /
                  activePositions.reduce((sum, p) => sum + p.amount, 0)) *
                100
              : 0,
          apy: pos.currentAPY,
        })),
      };

      logger.info("User summary requested", { userAddress });
      return res.json(summary);
    } catch (error) {
      logger.error("Error fetching user summary", {
        error,
        userAddress: req.params.userAddress,
      });
      return res.status(500).json({ error: "Failed to fetch user summary" });
    }
  }
);

// GET /api/v1/positions/:userAddress - Get user positions
router.get(
  "/:userAddress",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(30), // Cache for 30 seconds
  validateRequest({
    params: Joi.object({
      userAddress: schemas.stellarAddress,
    }),
    query: Joi.object({
      ...schemas.pagination,
      status: Joi.string()
        .valid("active", "withdrawn", "all")
        .default("active"),
      poolId: Joi.string().optional(),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { userAddress } = req.params;
      const {
        page: pageStr,
        limit: limitStr,
        status,
        poolId,
      } = req.query as any;

      const page = parseInt(pageStr) || 1;
      const limit = parseInt(limitStr) || 20;

      // Check if user is requesting their own positions or if they're authenticated
      if (req.user && req.user.address !== userAddress) {
        return res.status(403).json({
          error: "Access denied. You can only view your own positions.",
        });
      }

      // For testing/demo purposes, allow access without authentication
      // In production, this should require proper authentication

      const userPositions = mockPositions.get(userAddress) || [];
      let filteredPositions = [...userPositions];

      // Apply filters
      if (status !== "all") {
        filteredPositions = filteredPositions.filter(
          (pos) => pos.status === status
        );
      }

      if (poolId) {
        filteredPositions = filteredPositions.filter(
          (pos) => pos.poolId === poolId
        );
      }

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedPositions = filteredPositions.slice(startIndex, endIndex);

      // Calculate summary statistics
      const summary = {
        totalPositions: filteredPositions.length,
        totalLiquidity: filteredPositions.reduce(
          (sum, pos) => sum + pos.amount,
          0
        ),
        totalRewards: filteredPositions.reduce(
          (sum, pos) => sum + pos.accumulatedRewards,
          0
        ),
        projectedDailyRewards: filteredPositions.reduce(
          (sum, pos) => sum + pos.projectedDailyRewards,
          0
        ),
        averageAPY:
          filteredPositions.length > 0
            ? filteredPositions.reduce((sum, pos) => sum + pos.currentAPY, 0) /
              filteredPositions.length
            : 0,
      };

      const response = {
        positions: paginatedPositions,
        summary,
        pagination: {
          page: page.toString(),
          limit: limit.toString(),
          total: filteredPositions.length,
          totalPages: Math.ceil(filteredPositions.length / limit),
        },
        metadata: {
          userAddress,
          filters: { status, poolId },
          timestamp: new Date().toISOString(),
        },
      };

      logger.info("User positions requested", {
        userAddress,
        positionCount: paginatedPositions.length,
        requestedBy: req.user?.address || "anonymous",
      });

      return res.json(response);
    } catch (error) {
      logger.error("Error fetching user positions", {
        error,
        userAddress: req.params.userAddress,
      });
      return res.status(500).json({ error: "Failed to fetch user positions" });
    }
  }
);

// GET /api/v1/positions/:userAddress/:poolId - Get specific position details
router.get(
  "/:userAddress/:poolId",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(30),
  validateRequest({
    params: Joi.object({
      userAddress: schemas.stellarAddress,
      poolId: schemas.poolId,
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { userAddress, poolId } = req.params;

      // Check authorization
      if (req.user && req.user.address !== userAddress) {
        return res.status(403).json({
          error: "Access denied. You can only view your own positions.",
        });
      }

      // For testing/demo purposes, allow access without authentication

      const userPositions = mockPositions.get(userAddress) || [];
      const position = userPositions.find((pos) => pos.poolId === poolId);

      if (!position) {
        return res.status(404).json({ error: "Position not found" });
      }

      // Add detailed position information
      const positionDetails = {
        ...position,
        performance: {
          daysActive: Math.floor(
            (Date.now() - new Date(position.entryTime).getTime()) /
              (24 * 3600000)
          ),
          totalRewardsEarned: position.accumulatedRewards,
          effectiveAPY: position.currentAPY,
          timeBonus: position.timeWeightedScore > 7000 ? 1.1 : 1.0,
          stabilityBonus: position.timeWeightedScore > 8000 ? 1.25 : 1.0,
        },
        rewardHistory: [
          {
            date: new Date(Date.now() - 24 * 3600000).toISOString(),
            amount: 34.25,
            apy: 12.5,
          },
          {
            date: new Date(Date.now() - 2 * 24 * 3600000).toISOString(),
            amount: 32.1,
            apy: 12.1,
          },
          {
            date: new Date(Date.now() - 3 * 24 * 3600000).toISOString(),
            amount: 35.8,
            apy: 13.2,
          },
        ],
        projections: {
          nextWeekRewards: position.projectedDailyRewards * 7,
          nextMonthRewards: position.projectedDailyRewards * 30,
          breakEvenTime:
            position.amount > 0
              ? position.amount / (position.projectedDailyRewards * 365)
              : null,
        },
      };

      logger.info("Position details requested", { userAddress, poolId });
      return res.json(positionDetails);
    } catch (error) {
      logger.error("Error fetching position details", {
        error,
        userAddress: req.params.userAddress,
        poolId: req.params.poolId,
      });
      return res
        .status(500)
        .json({ error: "Failed to fetch position details" });
    }
  }
);

export default router;
