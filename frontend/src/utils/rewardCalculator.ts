// Dynamic reward calculation system
export interface UserLiquidityPosition {
  poolId: string;
  amount: number;
  entryTime: Date;
  assetCode: string;
  currentAPY: number;
}

export interface CalculatedRewards {
  dailyRewards: number;
  weeklyRewards: number;
  monthlyRewards: number;
  totalAccumulated: number;
  timeBonus: number;
  corridorBonus: number;
  healthBonus: number;
}

export class DynamicRewardCalculator {
  private static positions: Map<string, UserLiquidityPosition[]> = new Map();
  private static lastCalculation: Map<string, Date> = new Map();

  /**
   * Add a new liquidity position
   */
  static addLiquidityPosition(
    userAddress: string,
    poolId: string,
    amount: number,
    assetCode: string,
    currentAPY: number
  ): void {
    console.log("💰 Adding liquidity position:", {
      userAddress,
      poolId,
      amount,
      assetCode,
      currentAPY,
    });

    const userPositions = this.positions.get(userAddress) || [];

    // Check if user already has a position in this pool
    const existingPositionIndex = userPositions.findIndex(
      (p) => p.poolId === poolId
    );

    if (existingPositionIndex >= 0) {
      // Update existing position
      const existingPosition = userPositions[existingPositionIndex];
      userPositions[existingPositionIndex] = {
        ...existingPosition,
        amount: existingPosition.amount + amount,
        currentAPY: currentAPY, // Update to latest APY
      };
      console.log(
        "📈 Updated existing position:",
        userPositions[existingPositionIndex]
      );
    } else {
      // Add new position
      const newPosition: UserLiquidityPosition = {
        poolId,
        amount,
        entryTime: new Date(),
        assetCode,
        currentAPY,
      };
      userPositions.push(newPosition);
      console.log("🆕 Added new position:", newPosition);
    }

    this.positions.set(userAddress, userPositions);
    this.lastCalculation.set(userAddress, new Date());
  }

  /**
   * Calculate current rewards for a user
   */
  static calculateRewards(userAddress: string): CalculatedRewards {
    const userPositions = this.positions.get(userAddress) || [];
    const lastCalc = this.lastCalculation.get(userAddress) || new Date();

    if (userPositions.length === 0) {
      return {
        dailyRewards: 0,
        weeklyRewards: 0,
        monthlyRewards: 0,
        totalAccumulated: 0,
        timeBonus: 0,
        corridorBonus: 0,
        healthBonus: 0,
      };
    }

    let totalDailyRewards = 0;
    let totalAccumulated = 0;
    let avgTimeBonus = 0;
    let avgCorridorBonus = 0;
    let avgHealthBonus = 0;

    userPositions.forEach((position) => {
      const daysActive = Math.max(
        1,
        (Date.now() - position.entryTime.getTime()) / (24 * 60 * 60 * 1000)
      );

      // Calculate time bonus
      let timeBonus = 0;
      if (daysActive >= 90) timeBonus = 0.35; // 35% for 90+ days
      else if (daysActive >= 60) timeBonus = 0.25; // 25% for 60+ days
      else if (daysActive >= 30) timeBonus = 0.15; // 15% for 30+ days

      // Calculate corridor bonus based on pool
      let corridorBonus = 0;
      switch (position.poolId) {
        case "pool-1":
          corridorBonus = 0.6;
          break; // XLM/USDC
        case "pool-2":
          corridorBonus = 0.8;
          break; // XLM/EURC
        case "pool-3":
          corridorBonus = 0.4;
          break; // XLM/AQUA
        case "pool-4":
          corridorBonus = 1.5;
          break; // USDC/EURC
        default:
          corridorBonus = 0.2;
      }

      // Health bonus (assume good health for demo)
      const healthBonus = 0.7; // 70% health bonus

      // Calculate effective APY
      const baseAPY = position.currentAPY / 100;
      const effectiveAPY =
        baseAPY * (1 + timeBonus) * (1 + corridorBonus) * (1 + healthBonus);

      // Calculate daily rewards
      const dailyReward = (position.amount * effectiveAPY) / 365;
      totalDailyRewards += dailyReward;

      // Calculate accumulated rewards since last calculation
      const daysSinceLastCalc = Math.max(
        0.1,
        (Date.now() - lastCalc.getTime()) / (24 * 60 * 60 * 1000)
      );
      const accumulatedReward = dailyReward * daysSinceLastCalc;
      totalAccumulated += accumulatedReward;

      // Average bonuses
      avgTimeBonus += timeBonus;
      avgCorridorBonus += corridorBonus;
      avgHealthBonus += healthBonus;
    });

    // Average the bonuses
    const positionCount = userPositions.length;
    avgTimeBonus /= positionCount;
    avgCorridorBonus /= positionCount;
    avgHealthBonus /= positionCount;

    const result = {
      dailyRewards: totalDailyRewards,
      weeklyRewards: totalDailyRewards * 7,
      monthlyRewards: totalDailyRewards * 30,
      totalAccumulated: totalAccumulated,
      timeBonus: avgTimeBonus * 100, // Convert to percentage
      corridorBonus: avgCorridorBonus * 100,
      healthBonus: avgHealthBonus * 100,
    };

    console.log("🧮 Calculated rewards for", userAddress, ":", result);
    return result;
  }

  /**
   * Get user positions
   */
  static getUserPositions(userAddress: string): UserLiquidityPosition[] {
    return this.positions.get(userAddress) || [];
  }

  /**
   * Claim rewards (reduces accumulated amount)
   */
  static claimRewards(userAddress: string): number {
    const rewards = this.calculateRewards(userAddress);
    const claimAmount = rewards.totalAccumulated;

    // Reset last calculation time to now (rewards claimed)
    this.lastCalculation.set(userAddress, new Date());

    console.log("💸 Claimed rewards:", claimAmount, "for user:", userAddress);
    return claimAmount;
  }

  /**
   * Remove liquidity position
   */
  static removeLiquidityPosition(
    userAddress: string,
    poolId: string,
    amount: number
  ): boolean {
    const userPositions = this.positions.get(userAddress) || [];
    const positionIndex = userPositions.findIndex((p) => p.poolId === poolId);

    if (positionIndex >= 0) {
      const position = userPositions[positionIndex];

      if (position.amount <= amount) {
        // Remove entire position
        userPositions.splice(positionIndex, 1);
        console.log("🗑️ Removed entire position from pool:", poolId);
      } else {
        // Reduce position amount
        userPositions[positionIndex].amount -= amount;
        console.log("📉 Reduced position amount by:", amount);
      }

      this.positions.set(userAddress, userPositions);
      return true;
    }

    return false;
  }

  /**
   * Get total liquidity provided by user
   */
  static getTotalLiquidity(userAddress: string): number {
    const positions = this.getUserPositions(userAddress);
    return positions.reduce((total, pos) => total + pos.amount, 0);
  }

  /**
   * Clear all data (for testing)
   */
  static clearAllData(): void {
    this.positions.clear();
    this.lastCalculation.clear();
    console.log("🧹 Cleared all reward calculator data");
  }
}

export default DynamicRewardCalculator;
