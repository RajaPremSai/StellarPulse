import DynamicRewardCalculator from "./rewardCalculator";
import PoolPositionSync from "./poolPositionSync";

/**
 * Debug utility to test pool position synchronization
 */
export class DebugPoolPositions {
  /**
   * Add test liquidity positions for debugging
   */
  static addTestPositions(userAddress: string): void {
    console.log("🧪 Adding test liquidity positions for debugging...");

    // Add position to pool-1 (XLM/USDC)
    DynamicRewardCalculator.addLiquidityPosition(
      userAddress,
      "pool-1",
      1500, // 1500 XLM
      "XLM",
      18.2
    );

    // Add position to pool-2 (XLM/EURC)
    DynamicRewardCalculator.addLiquidityPosition(
      userAddress,
      "pool-2",
      800, // 800 XLM
      "XLM",
      22.8
    );

    console.log("✅ Test positions added");

    // Log current positions
    const positions = DynamicRewardCalculator.getUserPositions(userAddress);
    console.log("📊 Current user positions:", positions);

    // Log calculated rewards
    const rewards = DynamicRewardCalculator.calculateRewards(userAddress);
    console.log("💰 Current rewards:", rewards);
  }

  /**
   * Clear all test data
   */
  static clearTestData(): void {
    console.log("🧹 Clearing all test data...");
    DynamicRewardCalculator.clearAllData();
    console.log("✅ Test data cleared");
  }

  /**
   * Log current state for debugging
   */
  static logCurrentState(userAddress: string): void {
    console.log("🔍 Current Pool Position State:");
    console.log("================================");

    const positions = DynamicRewardCalculator.getUserPositions(userAddress);
    console.log("User Positions:", positions);

    const rewards = DynamicRewardCalculator.calculateRewards(userAddress);
    console.log("Calculated Rewards:", rewards);

    const summary = PoolPositionSync.getUserPositionSummary(userAddress);
    console.log("Position Summary:", summary);

    console.log("================================");
  }

  /**
   * Test pool sync functionality
   */
  static testPoolSync(userAddress: string, basePools: any[]): any[] {
    console.log("🔄 Testing pool synchronization...");

    const syncedPools = PoolPositionSync.updatePoolsWithUserPositions(
      basePools,
      userAddress
    );

    console.log("📊 Synced pools with user positions:");
    syncedPools.forEach((pool) => {
      if (pool.userPosition) {
        console.log(
          `  ${pool.id}: ${pool.userPosition.amount} ${pool.assetPair.assetACode}`
        );
      } else {
        console.log(`  ${pool.id}: No position`);
      }
    });

    return syncedPools;
  }
}

// Add to window for easy debugging in browser console
if (typeof window !== "undefined") {
  (window as any).debugPoolPositions = DebugPoolPositions;
}

export default DebugPoolPositions;
