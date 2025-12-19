import { randomBytes } from "crypto";
import {
  Pool,
  Position,
  PoolMetric,
  Reward,
  CreatePoolData,
  CreatePositionData,
  CreatePoolMetricData,
  CreateRewardData,
} from "../../backend/src/models/types";

// Stellar asset configurations
const STELLAR_ASSETS = {
  XLM: "native",
  USDC: "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
  EURC: "EURC:GA6HCMBLTZS5VYYBCATRBRZ3BZJMAFUDKYYF6AH6MVCMGWMRDNSWJPIH",
  AQUA: "AQUA:GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
  yXLM: "yXLM:GARDNV3Q7YGT4AKSDF25LT32YSCCW67UUQRWHAT7QHYPD5AAAAAAAAAA",
};

// Payment corridor configurations
const PAYMENT_CORRIDORS = [
  { assets: ["USDC", "XLM"], weight: 8, description: "USD-Stellar corridor" },
  { assets: ["EURC", "XLM"], weight: 7, description: "EUR-Stellar corridor" },
  { assets: ["USDC", "EURC"], weight: 6, description: "USD-EUR cross-border" },
  { assets: ["AQUA", "XLM"], weight: 4, description: "DeFi liquidity pair" },
  { assets: ["yXLM", "XLM"], weight: 3, description: "Yield farming pair" },
];

// User profiles for different provider types
const USER_PROFILES = {
  conservative: {
    name: "Conservative Provider",
    address: "GCONSERVATIVE7777777777777777777777777777777777777",
    behavior: {
      holdPeriod: { min: 30, max: 180 }, // days
      positionSize: { min: 10000, max: 100000 }, // USD equivalent
      corridorPreference: ["USDC/XLM", "EURC/XLM"],
      riskTolerance: "low",
    },
  },
  active: {
    name: "Active Trader",
    address: "GACTIVETRADER7777777777777777777777777777777777777",
    behavior: {
      holdPeriod: { min: 1, max: 14 }, // days
      positionSize: { min: 5000, max: 50000 },
      corridorPreference: ["USDC/XLM", "AQUA/XLM", "yXLM/XLM"],
      riskTolerance: "high",
    },
  },
  institutional: {
    name: "Institutional Provider",
    address: "GINSTITUTIONAL777777777777777777777777777777777777",
    behavior: {
      holdPeriod: { min: 60, max: 365 },
      positionSize: { min: 100000, max: 1000000 },
      corridorPreference: ["USDC/XLM", "EURC/XLM", "USDC/EURC"],
      riskTolerance: "low",
    },
  },
  mercenary: {
    name: "Mercenary Capital",
    address: "GMERCENARY77777777777777777777777777777777777777",
    behavior: {
      holdPeriod: { min: 0.1, max: 3 }, // hours to days
      positionSize: { min: 20000, max: 200000 },
      corridorPreference: ["AQUA/XLM", "yXLM/XLM"],
      riskTolerance: "very_high",
    },
  },
};

// Market condition presets
const MARKET_CONDITIONS = {
  bull: {
    name: "Bull Market",
    volumeMultiplier: 2.5,
    volatilityRange: { min: 500, max: 2000 }, // basis points
    liquidityGrowth: 1.8,
    slippageRange: { min: 10, max: 50 }, // basis points
  },
  bear: {
    name: "Bear Market",
    volumeMultiplier: 0.4,
    volatilityRange: { min: 3000, max: 8000 },
    liquidityGrowth: 0.6,
    slippageRange: { min: 100, max: 500 },
  },
  stable: {
    name: "Stable Market",
    volumeMultiplier: 1.0,
    volatilityRange: { min: 800, max: 2500 },
    liquidityGrowth: 1.0,
    slippageRange: { min: 20, max: 100 },
  },
  crisis: {
    name: "Market Crisis",
    volumeMultiplier: 0.2,
    volatilityRange: { min: 5000, max: 15000 },
    liquidityGrowth: 0.3,
    slippageRange: { min: 300, max: 1500 },
  },
};

export class SampleDataGenerator {
  private startDate: Date;
  private endDate: Date;

  constructor(
    startDate: Date = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
    endDate: Date = new Date()
  ) {
    this.startDate = startDate;
    this.endDate = endDate;
  }

  // Generate sample pools based on payment corridors
  generatePools(): CreatePoolData[] {
    return PAYMENT_CORRIDORS.map((corridor, index) => {
      const [assetA, assetB] = corridor.assets;
      const stellarPoolId = this.generateStellarPoolId(assetA, assetB);

      return {
        stellar_pool_id: stellarPoolId,
        asset_a: STELLAR_ASSETS[assetA as keyof typeof STELLAR_ASSETS],
        asset_b: STELLAR_ASSETS[assetB as keyof typeof STELLAR_ASSETS],
        base_rate: BigInt(Math.floor(500 + Math.random() * 1500)), // 5-20% base APY
        corridor_weight: corridor.weight,
        total_liquidity: BigInt(Math.floor(100000 + Math.random() * 900000)), // $100k-$1M
        health_score: Math.floor(4000 + Math.random() * 4000), // 40-80% health
        active: true,
      };
    });
  }

  // Generate positions for different user profiles
  generatePositions(pools: CreatePoolData[]): CreatePositionData[] {
    const positions: CreatePositionData[] = [];

    Object.values(USER_PROFILES).forEach((profile) => {
      // Each user has 1-3 positions
      const numPositions = Math.floor(1 + Math.random() * 3);

      for (let i = 0; i < numPositions; i++) {
        const pool = this.selectPoolForProfile(pools, profile);
        if (!pool) continue;

        const entryTime = this.randomDateBetween(this.startDate, this.endDate);
        const amount = this.generatePositionAmount(profile);

        positions.push({
          user_address: profile.address,
          pool_id: pool.stellar_pool_id, // Will be replaced with actual pool ID
          amount: BigInt(amount),
          entry_time: entryTime,
          accumulated_rewards: BigInt(
            Math.floor(amount * 0.05 * Math.random())
          ), // 0-5% rewards
          time_weighted_score: this.calculateTimeWeightedScore(
            amount,
            entryTime
          ),
        });
      }
    });

    return positions;
  }

  // Generate pool metrics over time
  generatePoolMetrics(
    pools: CreatePoolData[],
    condition: keyof typeof MARKET_CONDITIONS = "stable"
  ): CreatePoolMetricData[] {
    const metrics: CreatePoolMetricData[] = [];
    const marketCondition = MARKET_CONDITIONS[condition];

    pools.forEach((pool) => {
      // Generate daily metrics for the time period
      const daysBetween = Math.ceil(
        (this.endDate.getTime() - this.startDate.getTime()) /
          (24 * 60 * 60 * 1000)
      );

      for (let day = 0; day < daysBetween; day++) {
        const date = new Date(
          this.startDate.getTime() + day * 24 * 60 * 60 * 1000
        );

        // Add some randomness to make it realistic
        const baseVolume = Number(pool.total_liquidity) * 0.1; // 10% daily turnover base
        const volume24h = Math.floor(
          baseVolume * marketCondition.volumeMultiplier * (0.5 + Math.random())
        );

        const liquidityDepth = Math.floor(
          Number(pool.total_liquidity) *
            marketCondition.liquidityGrowth *
            (0.8 + Math.random() * 0.4)
        );

        metrics.push({
          pool_id: pool.stellar_pool_id, // Will be replaced with actual pool ID
          liquidity_depth: BigInt(liquidityDepth),
          volume_24h: BigInt(volume24h),
          volatility_score: Math.floor(
            marketCondition.volatilityRange.min +
              Math.random() *
                (marketCondition.volatilityRange.max -
                  marketCondition.volatilityRange.min)
          ),
          avg_slippage: Math.floor(
            marketCondition.slippageRange.min +
              Math.random() *
                (marketCondition.slippageRange.max -
                  marketCondition.slippageRange.min)
          ),
          calculated_at: date,
        });
      }
    });

    return metrics;
  }

  // Generate rewards based on positions and time
  generateRewards(positions: CreatePositionData[]): CreateRewardData[] {
    const rewards: CreateRewardData[] = [];

    positions.forEach((position) => {
      const daysSinceEntry = Math.floor(
        (this.endDate.getTime() - position.entry_time.getTime()) /
          (24 * 60 * 60 * 1000)
      );

      // Generate rewards for each week the position was active
      const weeksActive = Math.floor(daysSinceEntry / 7);

      for (let week = 0; week < weeksActive; week++) {
        const rewardDate = new Date(
          position.entry_time.getTime() + week * 7 * 24 * 60 * 60 * 1000
        );

        // Calculate weekly reward (simplified)
        const weeklyReward = Math.floor(
          Number(position.amount) * 0.002 * Math.random()
        ); // ~0.1% weekly

        if (weeklyReward > 0) {
          rewards.push({
            user_address: position.user_address,
            pool_id: position.pool_id,
            amount: BigInt(weeklyReward),
            asset_code: "USDC", // Simplified - rewards in USDC
            earned_at: rewardDate,
            claimed: Math.random() > 0.3, // 70% claimed
            claimed_at:
              Math.random() > 0.3
                ? new Date(
                    rewardDate.getTime() +
                      Math.random() * 7 * 24 * 60 * 60 * 1000
                  )
                : undefined,
          });
        }
      }
    });

    return rewards;
  }

  // Generate complete dataset for a specific market condition
  generateCompleteDataset(
    condition: keyof typeof MARKET_CONDITIONS = "stable"
  ) {
    const pools = this.generatePools();
    const positions = this.generatePositions(pools);
    const metrics = this.generatePoolMetrics(pools, condition);
    const rewards = this.generateRewards(positions);

    return {
      pools,
      positions,
      metrics,
      rewards,
      condition: MARKET_CONDITIONS[condition],
      metadata: {
        generatedAt: new Date(),
        timeRange: { start: this.startDate, end: this.endDate },
        userProfiles: Object.keys(USER_PROFILES),
        totalPools: pools.length,
        totalPositions: positions.length,
        totalMetrics: metrics.length,
        totalRewards: rewards.length,
      },
    };
  }

  // Helper methods
  private generateStellarPoolId(assetA: string, assetB: string): string {
    const hash = randomBytes(16).toString("hex");
    return `pool_${assetA}_${assetB}_${hash}`;
  }

  private selectPoolForProfile(
    pools: CreatePoolData[],
    profile: any
  ): CreatePoolData | null {
    const preferredPools = pools.filter((pool) => {
      const assetPair = this.getAssetPairName(pool.asset_a, pool.asset_b);
      return profile.behavior.corridorPreference.includes(assetPair);
    });

    return preferredPools.length > 0
      ? preferredPools[Math.floor(Math.random() * preferredPools.length)]
      : pools[Math.floor(Math.random() * pools.length)];
  }

  private getAssetPairName(assetA: string, assetB: string): string {
    const getAssetCode = (asset: string) => {
      return (
        Object.entries(STELLAR_ASSETS).find(
          ([_, value]) => value === asset
        )?.[0] || asset
      );
    };

    return `${getAssetCode(assetA)}/${getAssetCode(assetB)}`;
  }

  private generatePositionAmount(profile: any): number {
    const { min, max } = profile.behavior.positionSize;
    return Math.floor(min + Math.random() * (max - min));
  }

  private calculateTimeWeightedScore(amount: number, entryTime: Date): bigint {
    const daysActive = Math.max(
      1,
      Math.floor((Date.now() - entryTime.getTime()) / (24 * 60 * 60 * 1000))
    );
    return BigInt(Math.floor(amount * daysActive));
  }

  private randomDateBetween(start: Date, end: Date): Date {
    return new Date(
      start.getTime() + Math.random() * (end.getTime() - start.getTime())
    );
  }
}

// Export preset generators for different scenarios
export const generateBullMarketData = () =>
  new SampleDataGenerator().generateCompleteDataset("bull");
export const generateBearMarketData = () =>
  new SampleDataGenerator().generateCompleteDataset("bear");
export const generateStableMarketData = () =>
  new SampleDataGenerator().generateCompleteDataset("stable");
export const generateCrisisData = () =>
  new SampleDataGenerator().generateCompleteDataset("crisis");

// Export user profiles and market conditions for reference
export { USER_PROFILES, MARKET_CONDITIONS, PAYMENT_CORRIDORS, STELLAR_ASSETS };
