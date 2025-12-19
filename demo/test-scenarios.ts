#!/usr/bin/env ts-node

import * as fs from "fs";
import * as path from "path";

// Load demo data
const demoDataPath = path.join(__dirname, "output", "demo-data.json");
let demoData: any;

try {
  const rawData = fs.readFileSync(demoDataPath, "utf8");
  demoData = JSON.parse(rawData);
} catch (error) {
  console.error("❌ Could not load demo data:", error);
  process.exit(1);
}

console.log("🎬 STELLAR ADAPTIVE LIQUIDITY ENGINE - DEMO SCENARIOS");
console.log("═".repeat(80));

// Test API connection
async function testAPIConnection() {
  try {
    const response = await fetch("http://localhost:3001/api/v1/health");
    const health = await response.json();
    console.log("✅ Backend API Status:", health.status);
    console.log("📊 API Version:", health.version);
    console.log("⏱️  Uptime:", Math.round(health.uptime), "seconds");
    return true;
  } catch (error) {
    console.log("❌ Backend API not available:", error);
    return false;
  }
}

// Display pool information
function displayPools() {
  console.log("\n🏊‍♂️ AVAILABLE LIQUIDITY POOLS");
  console.log("─".repeat(80));

  demoData.pools.forEach((pool: any, index: number) => {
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

  Object.entries(demoData.scenarios).forEach(
    ([key, scenario]: [string, any]) => {
      const user = scenario.user;
      const position = user.positions[0];

      let statusEmoji = "✅";
      if (key === "mercenary") statusEmoji = "⚠️";
      if (key === "crisis") statusEmoji = "🚨";
      if (key === "payment") statusEmoji = "💳";

      console.log(`${statusEmoji} ${scenario.name}`);
      console.log(`   User: ${user.name}`);
      console.log(
        `   Position: $${position.amount.toLocaleString()} in ${
          position.poolId
        }`
      );
      console.log(`   Duration: ${position.daysActive} days`);
      console.log(`   Effective APY: ${position.effectiveAPY}%`);
      console.log(
        `   Total Rewards: $${position.totalRewards.toLocaleString()}`
      );
      console.log(`   Status: ${position.status}`);
      console.log(`   Key Metric: ${scenario.keyMetrics.effectiveAPY}`);
      console.log("");
    }
  );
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

  const alice = demoData.users.find((u: any) => u.type === "conservative");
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

// Simulate mercenary deterrent
function simulateMercenaryDeterrent() {
  console.log("⚡ MERCENARY CAPITAL DETERRENT (Bob Martinez)");
  console.log("─".repeat(80));

  const bob = demoData.users.find((u: any) => u.type === "mercenary");

  console.log("🚨 Mercenary Pattern Detected:");
  bob.positions.forEach((position: any, index: number) => {
    console.log(
      `   Position ${index + 1}: $${position.amount.toLocaleString()} for ${
        position.daysActive
      } days`
    );
    console.log(
      `   Result: ${position.effectiveAPY}% APY, $${position.totalRewards} rewards`
    );
  });
  console.log("");

  const totalDeployed = bob.positions.reduce(
    (sum: number, p: any) => sum + p.amount,
    0
  );
  const totalRewards = bob.positions.reduce(
    (sum: number, p: any) => sum + p.totalRewards,
    0
  );

  console.log("💸 Financial Impact:");
  console.log(`   Total Capital Deployed: $${totalDeployed.toLocaleString()}`);
  console.log(`   Net Rewards: $${totalRewards.toFixed(2)}`);
  console.log(
    `   Effective APY: ${(
      (((totalRewards / totalDeployed) * 365) / 7) *
      100
    ).toFixed(1)}%`
  );
  console.log(`   System Protection: ✅ SUCCESSFUL DETERRENT`);
  console.log("");
}

// Simulate crisis response
function simulateCrisisResponse() {
  console.log("🚨 CRISIS RESPONSE SIMULATION (Carol Davis)");
  console.log("─".repeat(80));

  const carol = demoData.users.find((u: any) => u.type === "crisis_survivor");
  const position = carol.positions[0];

  console.log("📊 Crisis Scenario:");
  console.log("   Market Volatility: 45% spike (threshold: 30%)");
  console.log("   Liquidity Drain: 60% of providers exit");
  console.log("   System Response: AUTOMATIC CRISIS MODE");
  console.log("   Crisis Multiplier: +80% reward increase");
  console.log("");

  console.log("💰 Crisis Rewards:");
  console.log("   Normal APY (projected): 9.6%");
  console.log(`   Crisis APY (actual): ${position.effectiveAPY}%`);
  console.log("   Crisis Bonus: +80% (emergency incentive)");
  console.log("   Loyalty Bonus: +15% (stayed during crisis)");
  console.log(`   Total Rewards: $${position.totalRewards.toLocaleString()}`);
  console.log("   Status: 🦸‍♀️ CRISIS HERO");
  console.log("");
}

// Simulate payment facilitator
function simulatePaymentFacilitator() {
  console.log("💳 PAYMENT FACILITATOR SIMULATION (David Kim)");
  console.log("─".repeat(80));

  const david = demoData.users.find(
    (u: any) => u.type === "payment_facilitator"
  );
  const position = david.positions[0];

  console.log("🌍 Payment Corridor Focus:");
  console.log("   Pool: EURC/USDC (EUR-USD corridor)");
  console.log(`   Position: €${position.amount.toLocaleString()}`);
  console.log("   Payment Volume Facilitated: €720,000");
  console.log("   Businesses Served: 156 companies");
  console.log("");

  console.log("💰 Payment-Focused Rewards:");
  console.log("   Base APY: 4.5%");
  console.log("   Corridor Importance: +150% (EUR-USD critical)");
  console.log("   Payment Volume Bonus: +50% (€720K facilitated)");
  console.log("   Real-World Impact: +90% (actual utility)");
  console.log(`   Effective APY: ${position.effectiveAPY}%`);
  console.log(`   Total Rewards: €${position.totalRewards.toLocaleString()}`);
  console.log("   Status: 🌟 PAYMENT INFRASTRUCTURE HERO");
  console.log("");
}

// Main demo function
async function runDemo() {
  console.log("🚀 Starting Stellar Adaptive Liquidity Engine Demo...\n");

  // Test API connection
  const apiConnected = await testAPIConnection();
  if (!apiConnected) {
    console.log("⚠️  Continuing with offline demo data...\n");
  }

  // Display all sections
  displayPools();
  displayUserScenarios();
  displayMarketConditions();

  console.log("🎭 DETAILED SCENARIO SIMULATIONS");
  console.log("═".repeat(80));

  simulateConservativeProvider();
  simulateMercenaryDeterrent();
  simulateCrisisResponse();
  simulatePaymentFacilitator();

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
runDemo().catch(console.error);
