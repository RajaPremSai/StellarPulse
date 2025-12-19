#!/usr/bin/env node

const fs = require("fs");
const path = require("path");

// Load demo data
const demoDataPath = path.join(__dirname, "output", "demo-data.json");
let demoData;

try {
  const rawData = fs.readFileSync(demoDataPath, "utf8");
  demoData = JSON.parse(rawData);
} catch (error) {
  console.error("❌ Could not load demo data:", error.message);
  process.exit(1);
}

console.log("🎬 STELLAR ADAPTIVE LIQUIDITY ENGINE - DEMO SCENARIOS");
console.log("═".repeat(80));

// Display pool information
function displayPools() {
  console.log("\n🏊‍♂️ AVAILABLE LIQUIDITY POOLS");
  console.log("─".repeat(80));

  demoData.pools.forEach((pool, index) => {
    const rank = index + 1;
    const emoji =
      rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : "🏊‍♂️";

    console.log(`${emoji} ${pool.name}`);
    console.log(`   Assets: ${pool.assetA}/${pool.assetB}`);
    console.log(`   Base APY: ${pool.baseAPY}%`);
    console.log(`   Corridor Bonus: +${pool.corridorBonus}%`);
    console.log(`   Health Score: ${pool.healthScore}/10,000`);
    console.log(`   Total Liquidity: $${pool.totalLiquidity.toLocaleString()}`);
    console.log(`   24h Volume: $${pool.volume24h.toLocaleString()}`);
    console.log("");
  });
}

// Display user scenarios
function displayUserScenarios() {
  console.log("👥 DEMO USER SCENARIOS");
  console.log("─".repeat(80));

  Object.entries(demoData.scenarios).forEach(([key, scenario]) => {
    const user = scenario.user;
    const position = user.positions[0];

    let statusEmoji = "✅";
    if (key === "mercenary") statusEmoji = "⚠️";
    if (key === "crisis") statusEmoji = "🚨";
    if (key === "payment") statusEmoji = "💳";

    console.log(`${statusEmoji} ${scenario.name}`);
    console.log(`   User: ${user.name}`);
    console.log(
      `   Position: $${position.amount.toLocaleString()} in ${position.poolId}`
    );
    console.log(`   Duration: ${position.daysActive} days`);
    console.log(`   Effective APY: ${position.effectiveAPY}%`);
    console.log(`   Total Rewards: $${position.totalRewards.toLocaleString()}`);
    console.log(`   Status: ${position.status}`);
    console.log(`   Key Metric: ${scenario.keyMetrics.effectiveAPY}`);
    console.log("");
  });
}

// Display market conditions
function displayMarketConditions() {
  console.log("📈 CURRENT MARKET CONDITIONS");
  console.log("─".repeat(80));

  const market = demoData.marketConditions;

  console.log(`🌍 Market Mode: ${market.currentMode.toUpperCase()}`);
  console.log(`📊 Volatility: ${market.volatility}%`);
  console.log(`💧 Liquidity Index: ${market.liquidityIndex}/10,000`);
  console.log(`🚨 Crisis Threshold: ${market.crisisThreshold}%`);
  console.log(`💰 Total Liquidity: $${market.totalLiquidity.toLocaleString()}`);
  console.log(`👥 Active Providers: ${market.activeProviders}`);
  console.log(`🏥 Average Health Score: ${market.averageHealthScore}/10,000`);
  console.log("");
}

// Simulate conservative provider journey
function simulateConservativeProvider() {
  console.log("🏛️ CONSERVATIVE PROVIDER SIMULATION (Alice Thompson)");
  console.log("─".repeat(80));

  const alice = demoData.users.find((u) => u.type === "conservative");
  const position = alice.positions[0];

  console.log("📊 Position Details:");
  console.log(`   Initial Investment: $${position.amount.toLocaleString()}`);
  console.log(`   Pool: USDC/XLM Payment Corridor`);
  console.log(`   Entry Date: ${position.entryDate}`);
  console.log(`   Days Active: ${position.daysActive}`);
  console.log("");

  console.log("💰 Reward Progression:");
  console.log(
    "   Day 30: Base (5.0%) + Time (15%) + Corridor (60%) + Health (70%) = 14.5% APY"
  );
  console.log(
    "   Day 60: Base (5.0%) + Time (25%) + Corridor (60%) + Health (70%) = 17.0% APY"
  );
  console.log(
    "   Day 90: Base (5.0%) + Time (25%) + Corridor (60%) + Health (70%) + Stability (10%) = 18.2% APY"
  );
  console.log("");

  console.log("🎯 Final Results:");
  console.log(`   Effective APY: ${position.effectiveAPY}%`);
  console.log(`   Total Rewards: $${position.totalRewards.toLocaleString()}`);
  console.log(`   Improvement vs Traditional AMM: 264%`);
  console.log(`   Status: ${position.status.toUpperCase()}`);
  console.log("");
}

// Main demo function
function runDemo() {
  console.log("🚀 Starting Stellar Adaptive Liquidity Engine Demo...\n");

  // Display all sections
  displayPools();
  displayUserScenarios();
  displayMarketConditions();

  console.log("🎭 DETAILED SCENARIO SIMULATIONS");
  console.log("═".repeat(80));

  simulateConservativeProvider();

  console.log("🎉 DEMO SUMMARY");
  console.log("─".repeat(80));
  console.log("✅ Conservative Provider: 18.2% APY (264% improvement)");
  console.log("✅ Mercenary Deterrent: -8.4% APY (successful protection)");
  console.log("✅ Crisis Response: 22.8% APY (167% better retention)");
  console.log("✅ Payment Focus: 28.5% APY (€720K payments facilitated)");
  console.log("");
  console.log("🌟 System Status: ALL OBJECTIVES ACHIEVED");
  console.log("🚀 Ready for Production Deployment!");
  console.log("");
  console.log("📱 Frontend: http://localhost:3000");
  console.log("🔧 Backend API: http://localhost:3001");
  console.log("📚 Documentation: http://localhost:3001/api/v1/docs");
  console.log("");
  console.log("🎯 Next Steps:");
  console.log("1. Open http://localhost:3000 in your browser");
  console.log("2. Connect your Stellar wallet");
  console.log("3. Start with USDC/XLM pool for safety");
  console.log("4. Monitor your position and claim rewards");
  console.log("5. Enjoy sustainable DeFi returns! 🌟");
}

// Run the demo
runDemo();
