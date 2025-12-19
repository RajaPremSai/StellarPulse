import { Router } from "express";
import Joi from "joi";
import { cacheMiddleware } from "../middleware/cache";
import { authRateLimit } from "../middleware/rate-limiter";
import { optionalAuth, AuthenticatedRequest } from "../middleware/auth";
import { validateRequest, schemas } from "../middleware/validation";
import { logger } from "../utils/logger";

const router = Router();

// Mock rewards data
const mockRewards = new Map([
  [
    "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
    [
      {
        id: "reward-001",
        userAddress: "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
        poolId: "USDC-XLM-001",
        amount: 1250,
        assetCode: "USDC",
        assetIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
        earnedAt: new Date(Date.now() - 24 * 3600000).toISOString(),
        claimedAt: null,
        claimed: false,
        rewardType: "liquidity_provision",
        calculationDetails: {
          baseRate: 500,
          corridorMultiplier: 1.8,
          healthMultiplier: 1.7,
          timeBonus: 1.1,
          stabilityBonus: 1.0,
        },
      },
      {
        id: "reward-002",
        userAddress: "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
        poolId: "EURC-XLM-001",
        amount: 285,
        assetCode: "EURC",
        assetIssuer: "GDHU6WRG4IEQXM5NZ4BMPKOXHW76MZM4Y2IEMFDVXBSDP6SJY4ITNPP2",
        earnedAt: new Date(Date.now() - 12 * 3600000).toISOString(),
        claimedAt: null,
        claimed: false,
        rewardType: "liquidity_provision",
        calculationDetails: {
          baseRate: 600,
          corridorMultiplier: 1.6,
          healthMultiplier: 1.56,
          timeBonus: 1.05,
          stabilityBonus: 1.0,
        },
      },
    ],
  ],
]);

// GET /api/v1/rewards/:userAddress - Get user rewards
router.get(
  "/:userAddress",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(30),
  validateRequest({
    params: Joi.object({
      userAddress: schemas.stellarAddress,
    }),
    query: Joi.object({
      ...schemas.pagination,
      status: Joi.string().valid("claimed", "unclaimed", "all").default("all"),
      poolId: Joi.string().optional(),
      assetCode: Joi.string().optional(),
      fromDate: Joi.date().iso().optional(),
      toDate: Joi.date().iso().optional(),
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
        assetCode,
        fromDate,
        toDate,
      } = req.query as any;

      const page = parseInt(pageStr) || 1;
      const limit = parseInt(limitStr) || 20;

      // Check authorization
      if (req.user && req.user.address !== userAddress) {
        return res.status(403).json({
          error: "Access denied. You can only view your own rewards.",
        });
      }

      // For testing/demo purposes, allow access without authentication

      const userRewards = mockRewards.get(userAddress) || [];
      let filteredRewards = [...userRewards];

      // Apply filters
      if (status !== "all") {
        const isClaimed = status === "claimed";
        filteredRewards = filteredRewards.filter(
          (reward) => reward.claimed === isClaimed
        );
      }

      if (poolId) {
        filteredRewards = filteredRewards.filter(
          (reward) => reward.poolId === poolId
        );
      }

      if (assetCode) {
        filteredRewards = filteredRewards.filter(
          (reward) => reward.assetCode === assetCode
        );
      }

      if (fromDate) {
        filteredRewards = filteredRewards.filter(
          (reward) => new Date(reward.earnedAt) >= new Date(fromDate)
        );
      }

      if (toDate) {
        filteredRewards = filteredRewards.filter(
          (reward) => new Date(reward.earnedAt) <= new Date(toDate)
        );
      }

      // Sort by earned date (newest first)
      filteredRewards.sort(
        (a, b) =>
          new Date(b.earnedAt).getTime() - new Date(a.earnedAt).getTime()
      );

      // Apply pagination
      const startIndex = (page - 1) * limit;
      const endIndex = startIndex + limit;
      const paginatedRewards = filteredRewards.slice(startIndex, endIndex);

      // Calculate summary statistics
      const summary = {
        totalRewards: filteredRewards.length,
        totalAmount: filteredRewards.reduce(
          (sum, reward) => sum + reward.amount,
          0
        ),
        unclaimedAmount: filteredRewards
          .filter((reward) => !reward.claimed)
          .reduce((sum, reward) => sum + reward.amount, 0),
        claimedAmount: filteredRewards
          .filter((reward) => reward.claimed)
          .reduce((sum, reward) => sum + reward.amount, 0),
        assetBreakdown: filteredRewards.reduce((acc, reward) => {
          const key = reward.assetCode;
          if (!acc[key]) {
            acc[key] = { total: 0, unclaimed: 0, claimed: 0 };
          }
          acc[key].total += reward.amount;
          if (reward.claimed) {
            acc[key].claimed += reward.amount;
          } else {
            acc[key].unclaimed += reward.amount;
          }
          return acc;
        }, {} as Record<string, { total: number; unclaimed: number; claimed: number }>),
      };

      const response = {
        rewards: paginatedRewards,
        summary,
        pagination: {
          page: page.toString(),
          limit: limit.toString(),
          total: filteredRewards.length,
          totalPages: Math.ceil(filteredRewards.length / limit),
        },
        metadata: {
          userAddress,
          filters: { status, poolId, assetCode, fromDate, toDate },
          timestamp: new Date().toISOString(),
        },
      };

      logger.info("User rewards requested", {
        userAddress,
        rewardCount: paginatedRewards.length,
        requestedBy: req.user?.address || "anonymous",
      });

      return res.json(response);
    } catch (error) {
      logger.error("Error fetching user rewards", {
        error,
        userAddress: req.params.userAddress,
      });
      return res.status(500).json({ error: "Failed to fetch user rewards" });
    }
  }
);

// GET /api/v1/rewards/:userAddress/claimable - Get claimable rewards summary
router.get(
  "/:userAddress/claimable",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(15), // Cache for 15 seconds (more frequent updates)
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
          error: "Access denied. You can only view your own rewards.",
        });
      }

      // For testing/demo purposes, allow access without authentication

      const userRewards = mockRewards.get(userAddress) || [];
      const claimableRewards = userRewards.filter((reward) => !reward.claimed);

      // Group by asset for easier claiming
      const claimableByAsset = claimableRewards.reduce((acc, reward) => {
        const key = `${reward.assetCode}-${reward.assetIssuer}`;
        if (!acc[key]) {
          acc[key] = {
            assetCode: reward.assetCode,
            assetIssuer: reward.assetIssuer,
            totalAmount: 0,
            rewardCount: 0,
            oldestReward: reward.earnedAt,
            newestReward: reward.earnedAt,
            rewards: [],
          };
        }

        acc[key].totalAmount += reward.amount;
        acc[key].rewardCount += 1;
        acc[key].rewards.push(reward);

        if (new Date(reward.earnedAt) < new Date(acc[key].oldestReward)) {
          acc[key].oldestReward = reward.earnedAt;
        }
        if (new Date(reward.earnedAt) > new Date(acc[key].newestReward)) {
          acc[key].newestReward = reward.earnedAt;
        }

        return acc;
      }, {} as Record<string, any>);

      const summary = {
        totalClaimableRewards: claimableRewards.length,
        totalClaimableAmount: claimableRewards.reduce(
          (sum, reward) => sum + reward.amount,
          0
        ),
        assetBreakdown: Object.values(claimableByAsset),
        estimatedGasCost: Object.keys(claimableByAsset).length * 100000, // Mock gas estimation
        canClaimAll: claimableRewards.length > 0,
      };

      logger.info("Claimable rewards requested", {
        userAddress,
        claimableCount: claimableRewards.length,
      });

      return res.json(summary);
    } catch (error) {
      logger.error("Error fetching claimable rewards", {
        error,
        userAddress: req.params.userAddress,
      });
      return res
        .status(500)
        .json({ error: "Failed to fetch claimable rewards" });
    }
  }
);

// GET /api/v1/rewards/:userAddress/history - Get reward history with analytics
router.get(
  "/:userAddress/history",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(120), // Cache for 2 minutes
  validateRequest({
    params: Joi.object({
      userAddress: schemas.stellarAddress,
    }),
    query: Joi.object({
      timeframe: Joi.string().valid("7d", "30d", "90d", "1y").default("30d"),
      groupBy: Joi.string().valid("day", "week", "month").default("day"),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { userAddress } = req.params;
      const { timeframe = "30d", groupBy = "day" } = req.query as any;

      // Check authorization
      if (req.user && req.user.address !== userAddress) {
        return res.status(403).json({
          error: "Access denied. You can only view your own rewards.",
        });
      }

      // For testing/demo purposes, allow access without authentication

      const userRewards = mockRewards.get(userAddress) || [];

      // Calculate timeframe boundaries
      const now = new Date();
      const timeframeMap: Record<string, number> = {
        "7d": 7,
        "30d": 30,
        "90d": 90,
        "1y": 365,
      };
      const timeframeDays = timeframeMap[timeframe] || 30;

      const startDate = new Date(now.getTime() - timeframeDays * 24 * 3600000);

      const filteredRewards = userRewards.filter(
        (reward) => new Date(reward.earnedAt) >= startDate
      );

      // Generate mock historical data for demonstration
      const historicalData = [];
      const groupIntervalMap: Record<string, number> = {
        day: 24 * 3600000,
        week: 7 * 24 * 3600000,
        month: 30 * 24 * 3600000,
      };
      const groupInterval = groupIntervalMap[groupBy] || 24 * 3600000;

      for (let i = 0; i < timeframeDays; i += groupInterval / (24 * 3600000)) {
        const date = new Date(startDate.getTime() + i * 24 * 3600000);
        historicalData.push({
          date: date.toISOString().split("T")[0],
          totalRewards: Math.random() * 100 + 20,
          rewardCount: Math.floor(Math.random() * 5) + 1,
          averageAPY: Math.random() * 5 + 10,
        });
      }

      const analytics = {
        timeframe,
        groupBy,
        totalRewards: filteredRewards.length,
        totalAmount: filteredRewards.reduce(
          (sum, reward) => sum + reward.amount,
          0
        ),
        averageDailyRewards:
          filteredRewards.length > 0
            ? filteredRewards.reduce((sum, reward) => sum + reward.amount, 0) /
              timeframeDays
            : 0,
        peakRewardDay:
          historicalData.length > 0
            ? historicalData.reduce(
                (peak, day) =>
                  day.totalRewards > peak.totalRewards ? day : peak,
                historicalData[0]
              )
            : null,
        trends: {
          rewardGrowth: Math.random() * 20 - 10, // Mock growth percentage
          consistencyScore: Math.random() * 100, // Mock consistency metric
        },
        historicalData,
      };

      logger.info("Reward history requested", {
        userAddress,
        timeframe,
        groupBy,
      });

      return res.json(analytics);
    } catch (error) {
      logger.error("Error fetching reward history", {
        error,
        userAddress: req.params.userAddress,
      });
      return res.status(500).json({ error: "Failed to fetch reward history" });
    }
  }
);

// POST /api/v1/rewards/:userAddress/claim - Simulate reward claiming (mock endpoint)
router.post(
  "/:userAddress/claim",
  authRateLimit,
  validateRequest({
    params: Joi.object({
      userAddress: schemas.stellarAddress,
    }),
    body: Joi.object({
      rewardIds: Joi.array().items(Joi.string()).optional(),
      assetCode: Joi.string().optional(),
      claimAll: Joi.boolean().default(false),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { userAddress } = req.params;
      const { rewardIds, assetCode, claimAll } = req.body;

      // This would normally interact with Soroban contracts
      // For now, return a mock response
      const mockClaimResult = {
        success: true,
        transactionId: "mock-tx-" + Date.now(),
        claimedRewards: rewardIds || ["reward-001", "reward-002"],
        totalAmount: 1535,
        gasUsed: 150000,
        timestamp: new Date().toISOString(),
      };

      logger.info("Reward claim simulated", {
        userAddress,
        rewardIds,
        assetCode,
        claimAll,
      });

      return res.json(mockClaimResult);
    } catch (error) {
      logger.error("Error processing reward claim", {
        error,
        userAddress: req.params.userAddress,
      });
      return res.status(500).json({ error: "Failed to process reward claim" });
    }
  }
);

export default router;
