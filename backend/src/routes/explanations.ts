import { Router } from "express";
import Joi from "joi";
import { cacheMiddleware } from "../middleware/cache";
import { authRateLimit } from "../middleware/rate-limiter";
import { optionalAuth, AuthenticatedRequest } from "../middleware/auth";
import { validateRequest, schemas } from "../middleware/validation";
import { logger } from "../utils/logger";

const router = Router();

// Mock configuration data for calculations
const mockConfig = {
  baseRewardRates: {
    "USDC-XLM": 500, // 5% base rate in basis points
    "EURC-XLM": 600, // 6% base rate
    "YUSDC-XLM": 450, // 4.5% base rate
  },
  corridorWeights: {
    "USDC-XLM": 8, // High importance for USD corridor
    "EURC-XLM": 7, // High importance for EUR corridor
    "YUSDC-XLM": 5, // Medium importance
  },
  healthWeights: {
    liquidity: 0.4, // 40%
    volume: 0.3, // 30%
    stability: 0.2, // 20%
    efficiency: 0.1, // 10%
  },
  timeBonusConfig: {
    dailyIncrease: 0.01, // 1% per day
    maxBonus: 0.25, // 25% maximum
    stabilityThreshold: 7, // 7 days for stability bonus
    stabilityBonus: 0.1, // 10% additional
  },
  penalties: {
    earlyWithdrawal: 0.5, // 50% penalty within 24h
    mercenaryThreshold: 7, // 7 days minimum
    mercenaryPenalty: 0.25, // 25% reduction
  },
};

// GET /api/v1/explanations/reward-calculation/:poolId - Get detailed reward calculation breakdown
router.get(
  "/reward-calculation/:poolId",
  authRateLimit,
  optionalAuth,
  cacheMiddleware(60),
  validateRequest({
    params: Joi.object({
      poolId: Joi.string().required(),
    }),
    query: Joi.object({
      amount: Joi.number().positive().optional(),
      userAddress: schemas.stellarAddress.optional(),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { poolId } = req.params;
      const { amount = 1000, userAddress } = req.query as any;

      // Mock pool data - in real implementation, fetch from database/contracts
      const poolData = {
        id: poolId,
        assetPair: poolId.split("-").slice(0, 2).join("-"),
        baseRate:
          mockConfig.baseRewardRates[poolId.split("-").slice(0, 2).join("-")] ||
          500,
        corridorWeight:
          mockConfig.corridorWeights[poolId.split("-").slice(0, 2).join("-")] ||
          5,
        healthScore: 7500, // Mock health score out of 10000
        totalLiquidity: 2500000,
        volume24h: 150000,
        volatilityScore: 2500,
        avgSlippage: 150,
      };

      // Calculate step-by-step breakdown
      const calculation = {
        inputParameters: {
          liquidityAmount: amount,
          poolId,
          assetPair: poolData.assetPair,
          calculationTime: new Date().toISOString(),
        },

        step1_baseRate: {
          description: "Base reward rate set by governance for this asset pair",
          value: poolData.baseRate,
          displayValue: `${(poolData.baseRate / 100).toFixed(2)}%`,
          formula: "Base rate configured for asset pair",
          reasoning:
            "This is the foundational reward rate before any multipliers or bonuses are applied.",
        },

        step2_corridorMultiplier: {
          description: "Payment corridor importance multiplier",
          corridorWeight: poolData.corridorWeight,
          multiplier: poolData.corridorWeight / 5.0, // Normalized to 1.0 for weight=5
          displayValue: `${(poolData.corridorWeight / 5.0).toFixed(2)}x`,
          formula: "corridor_weight / 5.0",
          reasoning: `This pool has importance level ${poolData.corridorWeight}/10 for cross-border payments. Higher importance = higher rewards.`,
        },

        step3_healthMultiplier: {
          description: "Pool health score multiplier",
          healthScore: poolData.healthScore,
          normalizedScore: poolData.healthScore / 10000,
          multiplier: (poolData.healthScore / 10000) * 2, // 0 to 2x multiplier
          displayValue: `${((poolData.healthScore / 10000) * 2).toFixed(2)}x`,
          formula: "(health_score / 10000) * 2",
          reasoning: `Pool health score of ${(
            poolData.healthScore / 100
          ).toFixed(
            1
          )}/100 translates to this multiplier. Better health = higher rewards.`,
          healthBreakdown: {
            liquidityScore: Math.floor(poolData.totalLiquidity / 10000), // Mock calculation
            volumeScore: Math.floor(poolData.volume24h / 1000), // Mock calculation
            stabilityScore: 10000 - poolData.volatilityScore,
            efficiencyScore: 10000 - poolData.avgSlippage * 10,
            weights: mockConfig.healthWeights,
          },
        },

        step4_timeBonus: {
          description: "Time-weighted bonus for position duration",
          daysActive: userAddress ? 15 : 0, // Mock user position age
          dailyIncrease: mockConfig.timeBonusConfig.dailyIncrease,
          maxBonus: mockConfig.timeBonusConfig.maxBonus,
          calculatedBonus: userAddress ? Math.min(15 * 0.01, 0.25) : 0,
          multiplier: userAddress ? 1 + Math.min(15 * 0.01, 0.25) : 1.0,
          displayValue: userAddress
            ? `${(Math.min(15 * 0.01, 0.25) * 100).toFixed(1)}%`
            : "0% (no position)",
          formula: "min(days_active * 0.01, 0.25)",
          reasoning: userAddress
            ? `Position held for 15 days earns ${(
                Math.min(15 * 0.01, 0.25) * 100
              ).toFixed(1)}% time bonus.`
            : "No existing position - time bonus would start accruing after providing liquidity.",
        },

        step5_stabilityBonus: {
          description: "Stability bonus for consistent liquidity provision",
          threshold: mockConfig.timeBonusConfig.stabilityThreshold,
          bonus: mockConfig.timeBonusConfig.stabilityBonus,
          qualifies: userAddress && 15 >= 7, // Mock check
          multiplier: userAddress && 15 >= 7 ? 1.1 : 1.0,
          displayValue: userAddress && 15 >= 7 ? "10%" : "0%",
          reasoning:
            userAddress && 15 >= 7
              ? "Position maintained for over 7 days without changes earns stability bonus."
              : "Stability bonus requires maintaining position for 7+ days without changes.",
        },

        finalCalculation: {
          formula:
            "base_rate × corridor_multiplier × health_multiplier × (1 + time_bonus) × stability_multiplier",
          components: {
            baseRate: poolData.baseRate / 10000, // Convert to decimal
            corridorMultiplier: poolData.corridorWeight / 5.0,
            healthMultiplier: (poolData.healthScore / 10000) * 2,
            timeMultiplier: userAddress ? 1 + Math.min(15 * 0.01, 0.25) : 1.0,
            stabilityMultiplier: userAddress && 15 >= 7 ? 1.1 : 1.0,
          },
        },
      };

      // Calculate final APY
      const finalAPY =
        calculation.finalCalculation.components.baseRate *
        calculation.finalCalculation.components.corridorMultiplier *
        calculation.finalCalculation.components.healthMultiplier *
        calculation.finalCalculation.components.timeMultiplier *
        calculation.finalCalculation.components.stabilityMultiplier;

      calculation.finalCalculation.result = {
        annualPercentageYield: finalAPY,
        displayValue: `${(finalAPY * 100).toFixed(2)}%`,
        estimatedDailyRewards: (amount * finalAPY) / 365,
        estimatedMonthlyRewards: (amount * finalAPY) / 12,
        estimatedAnnualRewards: amount * finalAPY,
      };

      // Add penalty information
      const penaltyInfo = {
        earlyWithdrawal: {
          threshold: "24 hours",
          penalty: `${mockConfig.penalties.earlyWithdrawal * 100}%`,
          description:
            "Withdrawing liquidity within 24 hours reduces rewards by 50%",
        },
        mercenaryLiquidity: {
          threshold: `${mockConfig.penalties.mercenaryThreshold} days`,
          penalty: `${mockConfig.penalties.mercenaryPenalty * 100}%`,
          description:
            "Frequent position changes (less than 7 days) incur mercenary penalty",
        },
      };

      const response = {
        calculation,
        penaltyInfo,
        metadata: {
          poolId,
          calculatedAt: new Date().toISOString(),
          configVersion: "1.0.0",
          disclaimer:
            "Calculations are estimates based on current conditions and may change.",
        },
      };

      logger.info("Reward calculation explanation requested", {
        poolId,
        amount,
        userAddress: userAddress || "anonymous",
      });

      return res.json(response);
    } catch (error) {
      logger.error("Error generating reward calculation explanation", {
        error,
        poolId: req.params.poolId,
      });
      return res.status(500).json({
        error: "Failed to generate reward calculation explanation",
      });
    }
  }
);

// GET /api/v1/explanations/apy-calculator - Real-time APY calculator
router.get(
  "/apy-calculator",
  authRateLimit,
  cacheMiddleware(30),
  validateRequest({
    query: Joi.object({
      poolId: Joi.string().required(),
      amount: Joi.number().positive().required(),
      durationDays: Joi.number().integer().min(1).max(365).default(30),
      healthScore: Joi.number().min(0).max(10000).optional(),
      corridorWeight: Joi.number().min(1).max(10).optional(),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const {
        poolId,
        amount,
        durationDays = 30,
        healthScore,
        corridorWeight,
      } = req.query as any;

      // Use provided values or defaults from mock config
      const assetPair = poolId.split("-").slice(0, 2).join("-");
      const baseRate = mockConfig.baseRewardRates[assetPair] || 500;
      const corridor =
        corridorWeight || mockConfig.corridorWeights[assetPair] || 5;
      const health = healthScore || 7500;

      // Calculate APY scenarios
      const scenarios = [
        {
          name: "Current Conditions",
          description:
            "Based on current pool health and your position duration",
          parameters: {
            baseRate: baseRate / 10000,
            corridorMultiplier: corridor / 5.0,
            healthMultiplier: (health / 10000) * 2,
            timeBonus: Math.min(durationDays * 0.01, 0.25),
            stabilityBonus: durationDays >= 7 ? 0.1 : 0,
          },
        },
        {
          name: "Optimal Conditions",
          description: "Maximum possible APY with perfect health score",
          parameters: {
            baseRate: baseRate / 10000,
            corridorMultiplier: corridor / 5.0,
            healthMultiplier: 2.0, // Perfect health score
            timeBonus: 0.25, // Maximum time bonus
            stabilityBonus: 0.1, // Stability bonus
          },
        },
        {
          name: "Conservative Estimate",
          description: "Lower-bound estimate with reduced health score",
          parameters: {
            baseRate: baseRate / 10000,
            corridorMultiplier: corridor / 5.0,
            healthMultiplier: 1.0, // Average health score
            timeBonus: 0, // No time bonus
            stabilityBonus: 0, // No stability bonus
          },
        },
      ];

      const calculatedScenarios = scenarios.map((scenario) => {
        const {
          baseRate,
          corridorMultiplier,
          healthMultiplier,
          timeBonus,
          stabilityBonus,
        } = scenario.parameters;

        const finalAPY =
          baseRate *
          corridorMultiplier *
          healthMultiplier *
          (1 + timeBonus) *
          (1 + stabilityBonus);

        return {
          ...scenario,
          results: {
            apy: finalAPY,
            apyDisplay: `${(finalAPY * 100).toFixed(2)}%`,
            dailyRewards: (amount * finalAPY) / 365,
            monthlyRewards: (amount * finalAPY) / 12,
            totalRewards: amount * finalAPY,
            projectedValue: amount + amount * finalAPY,
          },
        };
      });

      // Generate sensitivity analysis
      const sensitivityAnalysis = {
        healthScoreImpact: Array.from({ length: 11 }, (_, i) => {
          const testHealth = i * 1000; // 0 to 10000
          const healthMultiplier = (testHealth / 10000) * 2;
          const apy = (baseRate / 10000) * (corridor / 5.0) * healthMultiplier;
          return {
            healthScore: testHealth,
            healthDisplay: `${(testHealth / 100).toFixed(0)}/100`,
            apy: apy,
            apyDisplay: `${(apy * 100).toFixed(2)}%`,
          };
        }),

        durationImpact: Array.from({ length: 13 }, (_, i) => {
          const months = i; // 0 to 12 months
          const days = months * 30;
          const timeBonus = Math.min(days * 0.01, 0.25);
          const stabilityBonus = days >= 7 ? 0.1 : 0;
          const apy =
            (baseRate / 10000) *
            (corridor / 5.0) *
            ((health / 10000) * 2) *
            (1 + timeBonus) *
            (1 + stabilityBonus);
          return {
            months,
            days,
            timeBonus: timeBonus * 100,
            stabilityBonus: stabilityBonus * 100,
            apy: apy,
            apyDisplay: `${(apy * 100).toFixed(2)}%`,
          };
        }),
      };

      const response = {
        inputParameters: {
          poolId,
          amount,
          durationDays,
          assetPair,
        },
        scenarios: calculatedScenarios,
        sensitivityAnalysis,
        recommendations: {
          optimalDuration: "30+ days for maximum time bonus",
          healthOptimization:
            "Pool health above 75/100 provides optimal rewards",
          riskFactors: [
            "Pool health can fluctuate based on market conditions",
            "Early withdrawal penalties apply within 24 hours",
            "Reward rates may be adjusted by governance",
          ],
        },
        metadata: {
          calculatedAt: new Date().toISOString(),
          basedOnCurrentConfig: true,
        },
      };

      logger.info("APY calculator used", {
        poolId,
        amount,
        durationDays,
      });

      return res.json(response);
    } catch (error) {
      logger.error("Error in APY calculator", {
        error,
        query: req.query,
      });
      return res.status(500).json({
        error: "Failed to calculate APY scenarios",
      });
    }
  }
);

// GET /api/v1/explanations/pool-health/:poolId - Detailed pool health explanation
router.get(
  "/pool-health/:poolId",
  authRateLimit,
  cacheMiddleware(60),
  validateRequest({
    params: Joi.object({
      poolId: Joi.string().required(),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { poolId } = req.params;

      // Mock pool health data - in real implementation, fetch from metrics service
      const healthData = {
        poolId,
        overallScore: 7500,
        lastUpdated: new Date().toISOString(),

        components: {
          liquidity: {
            score: 8200,
            weight: mockConfig.healthWeights.liquidity,
            metrics: {
              totalLiquidity: 2500000,
              liquidityDepth: 1800000,
              optimalRange: "2M - 5M",
              currentStatus: "Good",
            },
          },
          volume: {
            score: 7000,
            weight: mockConfig.healthWeights.volume,
            metrics: {
              volume24h: 150000,
              averageTradeSize: 5000,
              tradeFrequency: 30,
              optimalRange: "100K - 500K daily",
              currentStatus: "Good",
            },
          },
          stability: {
            score: 9000,
            weight: mockConfig.healthWeights.stability,
            metrics: {
              volatility: 2.5,
              priceDeviation: 1.2,
              consistencyScore: 90,
              optimalRange: "< 5% volatility",
              currentStatus: "Excellent",
            },
          },
          efficiency: {
            score: 8000,
            weight: mockConfig.healthWeights.efficiency,
            metrics: {
              avgSlippage: 0.15,
              spreadTightness: 0.05,
              executionQuality: 95,
              optimalRange: "< 0.5% slippage",
              currentStatus: "Very Good",
            },
          },
        },

        calculation: {
          formula: "weighted_sum(component_scores × weights)",
          breakdown: [
            {
              component: "Liquidity",
              score: 8200,
              weight: 40,
              contribution: 3280,
            },
            {
              component: "Volume",
              score: 7000,
              weight: 30,
              contribution: 2100,
            },
            {
              component: "Stability",
              score: 9000,
              weight: 20,
              contribution: 1800,
            },
            {
              component: "Efficiency",
              score: 8000,
              weight: 10,
              contribution: 800,
            },
          ],
          totalScore: 7980,
        },

        recommendations: [
          "Liquidity depth is healthy but could benefit from additional providers",
          "Trading volume is good for current market conditions",
          "Price stability is excellent - maintain current provider base",
          "Slippage rates are competitive for this asset pair",
        ],

        riskFactors: [
          "Large withdrawals could temporarily impact liquidity score",
          "Market volatility may affect stability component",
          "Competition from other pools may impact volume",
        ],
      };

      const response = {
        poolId,
        healthData,
        metadata: {
          calculatedAt: new Date().toISOString(),
          dataFreshness: "Real-time",
          nextUpdate: new Date(Date.now() + 60000).toISOString(),
        },
      };

      logger.info("Pool health explanation requested", { poolId });

      return res.json(response);
    } catch (error) {
      logger.error("Error generating pool health explanation", {
        error,
        poolId: req.params.poolId,
      });
      return res.status(500).json({
        error: "Failed to generate pool health explanation",
      });
    }
  }
);

// GET /api/v1/explanations/historical-performance/:poolId - Historical performance data
router.get(
  "/historical-performance/:poolId",
  authRateLimit,
  cacheMiddleware(300), // 5 minute cache for historical data
  validateRequest({
    params: Joi.object({
      poolId: Joi.string().required(),
    }),
    query: Joi.object({
      timeframe: Joi.string().valid("7d", "30d", "90d", "1y").default("30d"),
      metrics: Joi.array()
        .items(Joi.string().valid("apy", "health", "liquidity", "volume"))
        .default(["apy", "health"]),
    }),
  }),
  async (req: AuthenticatedRequest, res) => {
    try {
      const { poolId } = req.params;
      const { timeframe = "30d", metrics = ["apy", "health"] } =
        req.query as any;

      // Generate mock historical data - in real implementation, fetch from database
      const days =
        timeframe === "7d"
          ? 7
          : timeframe === "30d"
          ? 30
          : timeframe === "90d"
          ? 90
          : 365;
      const dataPoints = [];

      const baseValues = {
        apy: 12.5,
        healthScore: 7500,
        liquidityDepth: 2500000,
        volume24h: 150000,
        volatilityScore: 2500,
        avgSlippage: 150,
      };

      for (let i = days - 1; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);

        // Add realistic variance and trends
        const trendFactor = (days - i) / days;
        const randomFactor = (Math.random() - 0.5) * 0.2; // ±10% variance

        dataPoints.push({
          timestamp: date.toISOString(),
          date: date.toLocaleDateString(),
          apy: Math.max(
            0,
            baseValues.apy *
              (1 + Math.sin(trendFactor * Math.PI) * 0.3 + randomFactor)
          ),
          healthScore: Math.max(
            0,
            Math.min(
              10000,
              baseValues.healthScore *
                (1 + trendFactor * 0.1 + randomFactor * 0.5)
            )
          ),
          liquidityDepth: Math.max(
            0,
            baseValues.liquidityDepth * (1 + trendFactor * 0.2 + randomFactor)
          ),
          volume24h: Math.max(
            0,
            baseValues.volume24h * (1 + randomFactor * 0.8)
          ),
          volatilityScore: Math.max(
            0,
            Math.min(
              10000,
              baseValues.volatilityScore * (1 + randomFactor * 0.4)
            )
          ),
          avgSlippage: Math.max(
            0,
            baseValues.avgSlippage * (1 + randomFactor * 0.3)
          ),
          totalRewardsDistributed: Math.max(
            0,
            50000 + (days - i) * 1000 + Math.random() * 5000
          ),
        });
      }

      // Calculate trend analysis
      const first = dataPoints[0];
      const last = dataPoints[dataPoints.length - 1];

      const calculateTrend = (firstValue: number, lastValue: number) => {
        const change = ((lastValue - firstValue) / firstValue) * 100;
        const direction =
          Math.abs(change) < 1 ? "stable" : change > 0 ? "up" : "down";
        return {
          direction: direction as "up" | "down" | "stable",
          change,
          changeDisplay: `${change > 0 ? "+" : ""}${change.toFixed(2)}%`,
          period: timeframe,
        };
      };

      const trendAnalysis = {
        apyTrend: calculateTrend(first.apy, last.apy),
        healthTrend: calculateTrend(first.healthScore, last.healthScore),
        liquidityTrend: calculateTrend(
          first.liquidityDepth,
          last.liquidityDepth
        ),
        insights: [] as string[],
      };

      // Generate insights based on trends
      if (Math.abs(trendAnalysis.apyTrend.change) > 5) {
        trendAnalysis.insights.push(
          `APY has ${
            trendAnalysis.apyTrend.direction === "up"
              ? "increased"
              : "decreased"
          } significantly by ${Math.abs(trendAnalysis.apyTrend.change).toFixed(
            1
          )}% over the ${timeframe} period`
        );
      }

      if (Math.abs(trendAnalysis.healthTrend.change) > 10) {
        trendAnalysis.insights.push(
          `Pool health has ${
            trendAnalysis.healthTrend.direction === "up"
              ? "improved"
              : "declined"
          } by ${Math.abs(trendAnalysis.healthTrend.change).toFixed(1)}%`
        );
      }

      if (Math.abs(trendAnalysis.liquidityTrend.change) > 15) {
        trendAnalysis.insights.push(
          `Liquidity has ${
            trendAnalysis.liquidityTrend.direction === "up"
              ? "grown"
              : "decreased"
          } by ${Math.abs(trendAnalysis.liquidityTrend.change).toFixed(1)}%`
        );
      }

      if (trendAnalysis.insights.length === 0) {
        trendAnalysis.insights.push(
          "Pool metrics have remained relatively stable over this period"
        );
      }

      // Add correlation insights
      const apyHealthCorrelation = calculateCorrelation(
        dataPoints.map((p) => p.apy),
        dataPoints.map((p) => p.healthScore)
      );

      if (apyHealthCorrelation > 0.7) {
        trendAnalysis.insights.push(
          "Strong positive correlation between APY and pool health observed"
        );
      } else if (apyHealthCorrelation < -0.7) {
        trendAnalysis.insights.push(
          "Negative correlation between APY and pool health - investigate market conditions"
        );
      }

      const response = {
        poolId,
        timeframe,
        requestedMetrics: metrics,
        dataPoints: dataPoints.map((point) => {
          // Filter data points to only include requested metrics
          const filteredPoint: any = {
            timestamp: point.timestamp,
            date: point.date,
          };

          if (metrics.includes("apy")) filteredPoint.apy = point.apy;
          if (metrics.includes("health"))
            filteredPoint.healthScore = point.healthScore;
          if (metrics.includes("liquidity"))
            filteredPoint.liquidityDepth = point.liquidityDepth;
          if (metrics.includes("volume"))
            filteredPoint.volume24h = point.volume24h;

          return filteredPoint;
        }),
        trendAnalysis,
        statistics: {
          dataPointCount: dataPoints.length,
          averageAPY:
            dataPoints.reduce((sum, p) => sum + p.apy, 0) / dataPoints.length,
          averageHealthScore:
            dataPoints.reduce((sum, p) => sum + p.healthScore, 0) /
            dataPoints.length,
          maxAPY: Math.max(...dataPoints.map((p) => p.apy)),
          minAPY: Math.min(...dataPoints.map((p) => p.apy)),
          volatility: calculateVolatility(dataPoints.map((p) => p.apy)),
        },
        metadata: {
          generatedAt: new Date().toISOString(),
          dataSource: "Historical pool metrics",
          updateFrequency: "Every 60 seconds",
        },
      };

      logger.info("Historical performance data requested", {
        poolId,
        timeframe,
        metrics,
      });

      return res.json(response);
    } catch (error) {
      logger.error("Error generating historical performance data", {
        error,
        poolId: req.params.poolId,
        query: req.query,
      });
      return res.status(500).json({
        error: "Failed to generate historical performance data",
      });
    }
  }
);

// Helper function to calculate correlation coefficient
function calculateCorrelation(x: number[], y: number[]): number {
  const n = x.length;
  if (n !== y.length || n === 0) return 0;

  const sumX = x.reduce((a, b) => a + b, 0);
  const sumY = y.reduce((a, b) => a + b, 0);
  const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
  const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);
  const sumYY = y.reduce((sum, yi) => sum + yi * yi, 0);

  const numerator = n * sumXY - sumX * sumY;
  const denominator = Math.sqrt(
    (n * sumXX - sumX * sumX) * (n * sumYY - sumY * sumY)
  );

  return denominator === 0 ? 0 : numerator / denominator;
}

// Helper function to calculate volatility (standard deviation)
function calculateVolatility(values: number[]): number {
  if (values.length === 0) return 0;

  const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
  const squaredDiffs = values.map((val) => Math.pow(val - mean, 2));
  const avgSquaredDiff =
    squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;

  return Math.sqrt(avgSquaredDiff);
}
