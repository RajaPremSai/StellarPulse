const fs = require("fs");
const path = require("path");

// Simple demo data generator without TypeScript complications
function generateDemoData() {
  console.log(
    "🚀 Generating Demo Data for Stellar Adaptive Liquidity Engine\n"
  );

  // Create output directory
  const outputDir = path.join(__dirname, "output");
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  // Generate sample pools
  const pools = [
    {
      id: "USDC-XLM-001",
      stellar_pool_id: "pool_usdc_xlm_001",
      asset_a: "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      asset_b: "native",
      base_rate: 500, // 5% base rate in basis points
      corridor_weight: 9, // High importance for payment corridor
      total_liquidity: 1500000n,
      health_score: 8500,
      active: true,
      created_at: new Date("2024-01-01"),
      updated_at: new Date(),
    },
    {
      id: "EURC-XLM-001",
      stellar_pool_id: "pool_eurc_xlm_001",
      asset_a: "EURC:GA6HCMBLTZS5VYYBCATRBRZ3BZJMAFUDKYYF6AH6MVCMGWMRDNSWJPIH",
      asset_b: "native",
      base_rate: 450, // 4.5% base rate
      corridor_weight: 8, // High importance for EUR corridor
      total_liquidity: 800000n,
      health_score: 7800,
      active: true,
      created_at: new Date("2024-01-01"),
      updated_at: new Date(),
    },
    {
      id: "AQUA-XLM-001",
      stellar_pool_id: "pool_aqua_xlm_001",
      asset_a: "AQUA:GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
      asset_b: "native",
      base_rate: 800, // 8% base rate (higher risk)
      corridor_weight: 3, // Lower importance (DeFi token)
      total_liquidity: 300000n,
      health_score: 6200,
      active: true,
      created_at: new Date("2024-01-01"),
      updated_at: new Date(),
    },
  ];

  // Generate sample positions
  const positions = [
    {
      id: "pos-conservative-001",
      user_address: "GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123",
      pool_id: "USDC-XLM-001",
      amount: 50000n,
      entry_time: new Date(Date.now() - 90 * 24 * 60 * 60 * 1000), // 90 days ago
      last_claim: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000), // 7 days ago
      accumulated_rewards: 1250n,
      time_weighted_score: 8500n,
      status: "active",
    },
    {
      id: "pos-conservative-002",
      user_address: "GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123",
      pool_id: "EURC-XLM-001",
      amount: 30000n,
      entry_time: new Date(Date.now() - 60 * 24 * 60 * 60 * 1000), // 60 days ago
      last_claim: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      accumulated_rewards: 285n,
      time_weighted_score: 7200n,
      status: "active",
    },
    {
      id: "pos-mercenary-001",
      user_address: "GMERCENARY1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234",
      pool_id: "AQUA-XLM-001",
      amount: 20000n,
      entry_time: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000), // 14 days ago
      last_claim: null,
      accumulated_rewards: -500n, // Negative due to penalties
      time_weighted_score: 1200n, // Low score due to short duration
      status: "withdrawn",
    },
  ];

  // Generate sample rewards
  const rewards = [
    {
      id: "reward-001",
      user_address: "GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123",
      pool_id: "USDC-XLM-001",
      amount: 1250n,
      asset_code: "USDC",
      asset_issuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      earned_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      claimed_at: null,
      claimed: false,
      reward_type: "liquidity_provision",
      calculation_details: {
        base_rate: 500,
        corridor_multiplier: 1.8,
        health_multiplier: 1.7,
        time_bonus: 1.25,
        stability_bonus: 1.1,
      },
    },
    {
      id: "reward-002",
      user_address: "GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123",
      pool_id: "EURC-XLM-001",
      amount: 285n,
      asset_code: "EURC",
      asset_issuer: "GA6HCMBLTZS5VYYBCATRBRZ3BZJMAFUDKYYF6AH6MVCMGWMRDNSWJPIH",
      earned_at: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
      claimed_at: null,
      claimed: false,
      reward_type: "liquidity_provision",
      calculation_details: {
        base_rate: 450,
        corridor_multiplier: 1.6,
        health_multiplier: 1.56,
        time_bonus: 1.2,
        stability_bonus: 1.1,
      },
    },
  ];

  // Generate pool metrics
  const poolMetrics = [];
  const now = new Date();

  pools.forEach((pool) => {
    // Generate 30 days of metrics
    for (let i = 0; i < 30; i++) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);

      poolMetrics.push({
        id: `metric-${pool.id}-${i}`,
        pool_id: pool.id,
        liquidity_depth: pool.total_liquidity,
        volume_24h: BigInt(
          Math.floor(
            Number(pool.total_liquidity) * 0.1 * (0.8 + Math.random() * 0.4)
          )
        ),
        volatility_score: Math.floor(
          pool.health_score * 0.2 + Math.random() * 1000
        ),
        avg_slippage: Math.floor(25 + Math.random() * 50),
        calculated_at: date,
      });
    }
  });

  // Create comprehensive demo data
  const demoData = {
    timestamp: new Date().toISOString(),
    pools: pools,
    positions: positions,
    rewards: rewards,
    pool_metrics: poolMetrics,
    scenarios: {
      conservative: {
        profile: "Long-term, risk-averse provider",
        duration: 90,
        pools: ["USDC-XLM-001", "EURC-XLM-001"],
        expected_apy: 18.2,
        total_rewards: 1535,
        key_features: [
          "Time-weighted bonuses",
          "Corridor importance",
          "Stability rewards",
        ],
      },
      mercenary: {
        profile: "Short-term extractive behavior",
        duration: 14,
        pools: ["AQUA-XLM-001"],
        expected_apy: -8.4,
        total_penalties: 1050,
        key_features: [
          "Pattern recognition",
          "Escalating penalties",
          "Deterrent effect",
        ],
      },
      crisis: {
        profile: "Institutional provider during market stress",
        duration: 45,
        crisis_multiplier: 1.8,
        expected_apy: 22.8,
        key_features: [
          "Crisis mode activation",
          "Automatic incentive increases",
          "Liquidity retention",
        ],
      },
    },
  };

  // Convert BigInt values to strings for JSON serialization
  const jsonData = JSON.stringify(
    demoData,
    (key, value) => (typeof value === "bigint" ? value.toString() : value),
    2
  );

  // Save demo data
  const demoFilePath = path.join(outputDir, "demo-data.json");
  fs.writeFileSync(demoFilePath, jsonData);

  console.log("✅ Demo data generated successfully!\n");
  console.log(`📊 Generated Data:`);
  console.log(`   - ${pools.length} pools (USDC/XLM, EURC/XLM, AQUA/XLM)`);
  console.log(
    `   - ${positions.length} positions (Conservative + Mercenary examples)`
  );
  console.log(`   - ${rewards.length} rewards (Unclaimed rewards for testing)`);
  console.log(
    `   - ${poolMetrics.length} pool metrics (30 days of historical data)`
  );
  console.log(`   - 3 demo scenarios (Conservative, Mercenary, Crisis)`);

  console.log(`\n💾 Saved to: ${demoFilePath}`);

  // Display scenario calculations
  console.log("\n🧮 Scenario Calculations:\n");

  // Conservative Provider Calculation
  const conservativePool = pools[0]; // USDC/XLM
  const baseRate = conservativePool.base_rate / 100; // Convert basis points to percentage
  const timeBonus = 1.25; // 25% for 90 days
  const corridorBonus = 1.8; // 80% for payment corridor
  const healthBonus = 1 + (conservativePool.health_score / 10000) * 0.7; // Health-based bonus
  const effectiveAPY = baseRate * timeBonus * corridorBonus * healthBonus;

  console.log("📈 Conservative Provider (90 days, USDC/XLM):");
  console.log(`   Base Rate: ${baseRate}%`);
  console.log(
    `   Time Bonus: +${((timeBonus - 1) * 100).toFixed(1)}% (90 days)`
  );
  console.log(
    `   Corridor Bonus: +${((corridorBonus - 1) * 100).toFixed(
      1
    )}% (payment corridor)`
  );
  console.log(
    `   Health Bonus: +${((healthBonus - 1) * 100).toFixed(
      1
    )}% (health score: ${conservativePool.health_score})`
  );
  console.log(`   Effective APY: ${effectiveAPY.toFixed(2)}%`);

  const positionAmount = 50000;
  const totalRewards = ((positionAmount * effectiveAPY) / 100) * (90 / 365);
  console.log(
    `   90-day rewards on $${positionAmount.toLocaleString()}: $${totalRewards.toFixed(
      2
    )}`
  );

  console.log("\n🚫 Mercenary Capital Deterrent (14 days, AQUA/XLM):");
  console.log(`   Base Rate: ${pools[2].base_rate / 100}%`);
  console.log(`   Early Withdrawal Penalty: -50%`);
  console.log(`   Pattern Recognition Penalty: -25%`);
  console.log(`   Net Effect: Negative returns (-$1,050)`);
  console.log(
    `   System Protection: ✅ Successfully deters extractive behavior`
  );

  console.log("\n🎯 Next Steps:");
  console.log("   1. Load this data into your backend database");
  console.log("   2. Test API endpoints with realistic data");
  console.log("   3. Use frontend dashboard to visualize scenarios");
  console.log("   4. Run performance tests with sample data");

  return demoData;
}

// Run if called directly
if (require.main === module) {
  generateDemoData();
}

module.exports = { generateDemoData };
