import { PoolData, UserPosition } from "../types";
import DynamicRewardCalculator from "./rewardCalculator";

/**
 * Utility to sync dynamic user positions with pool data
 */
export class PoolPositionSync {
  /**
   * Update pools with real user positions from DynamicRewardCalculator
   */
  static updatePoolsWithUserPositions(
    pools: PoolData[],
    userAddress: string | null
  ): PoolData[] {
    if (!userAddress) {
      // If no user connected, remove all user positions
      return pools.map((pool) => ({
        ...pool,
        userPosition: undefined,
      }));
    }

    // Get real user positions from calculator
    const userPositions = DynamicRewardCalculator.getUserPositions(userAddress);
    const rewards = DynamicRewardCalculator.calculateRewards(userAddress);

    // Create a map of pool positions
    const positionMap = new Map<string, any>();
    userPositions.forEach((position) => {
      positionMap.set(position.poolId, position);
    });

    // Update each pool with real user position data
    return pools.map((pool) => {
      const userPosition = positionMap.get(pool.id);

      if (userPosition) {
        // Calculate time since entry
        const daysSinceEntry = Math.max(
          1,
          (Date.now() - userPosition.entryTime.getTime()) /
            (24 * 60 * 60 * 1000)
        );

        // Calculate accumulated rewards for this specific pool
        const poolRewards = this.calculatePoolSpecificRewards(
          userPosition,
          rewards
        );

        const updatedUserPosition: UserPosition = {
          id: `pos-${pool.id}`,
          poolId: pool.id,
          amount: userPosition.amount,
          entryTime: userPosition.entryTime.toISOString(),
          lastClaim: new Date(
            Date.now() - 2 * 24 * 60 * 60 * 1000
          ).toISOString(), // Mock last claim
          accumulatedRewards: poolRewards,
          timeWeightedScore: this.calculateTimeWeightedScore(daysSinceEntry),
          estimatedAPY: userPosition.currentAPY,
        };

        return {
          ...pool,
          userPosition: updatedUserPosition,
        };
      } else {
        // No position in this pool
        return {
          ...pool,
          userPosition: undefined,
        };
      }
    });
  }

  /**
   * Calculate pool-specific rewards from total rewards
   */
  private static calculatePoolSpecificRewards(
    position: any,
    totalRewards: any
  ): number {
    // For simplicity, distribute rewards proportionally based on position size
    // In a real system, this would be tracked per pool
    const baseReward =
      (position.amount / 10000) * totalRewards.totalAccumulated;
    return Math.max(0, baseReward);
  }

  /**
   * Calculate time-weighted score based on days since entry
   */
  private static calculateTimeWeightedScore(daysSinceEntry: number): number {
    if (daysSinceEntry >= 90) return 1.35; // 35% bonus for 90+ days
    if (daysSinceEntry >= 60) return 1.25; // 25% bonus for 60+ days
    if (daysSinceEntry >= 30) return 1.15; // 15% bonus for 30+ days
    if (daysSinceEntry >= 7) return 1.05; // 5% bonus for 7+ days
    return 1.0; // No bonus for less than 7 days
  }

  /**
   * Get user position summary across all pools
   */
  static getUserPositionSummary(userAddress: string): {
    totalLiquidity: number;
    totalRewards: number;
    activePoolCount: number;
    averageAPY: number;
  } {
    const positions = DynamicRewardCalculator.getUserPositions(userAddress);
    const rewards = DynamicRewardCalculator.calculateRewards(userAddress);

    if (positions.length === 0) {
      return {
        totalLiquidity: 0,
        totalRewards: 0,
        activePoolCount: 0,
        averageAPY: 0,
      };
    }

    const totalLiquidity = positions.reduce((sum, pos) => sum + pos.amount, 0);
    const averageAPY =
      positions.reduce((sum, pos) => sum + pos.currentAPY, 0) /
      positions.length;

    return {
      totalLiquidity,
      totalRewards: rewards.totalAccumulated,
      activePoolCount: positions.length,
      averageAPY,
    };
  }

  /**
   * Check if user has any positions
   */
  static hasUserPositions(userAddress: string | null): boolean {
    if (!userAddress) return false;
    const positions = DynamicRewardCalculator.getUserPositions(userAddress);
    return positions.length > 0;
  }

  /**
   * Get position amount for specific pool
   */
  static getPoolPositionAmount(
    userAddress: string | null,
    poolId: string
  ): number {
    if (!userAddress) return 0;
    const positions = DynamicRewardCalculator.getUserPositions(userAddress);
    const position = positions.find((p) => p.poolId === poolId);
    return position?.amount || 0;
  }
}

export default PoolPositionSync;
