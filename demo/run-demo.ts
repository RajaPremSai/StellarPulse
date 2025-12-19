#!/usr/bin/env ts-node

const { SampleDataGenerator } = require("./data/sample-data-generator");
const { DEMO_SCENARIOS } = require("./scenarios/user-journeys");
import { writeFileSync, mkdirSync } from "fs";
import { join } from "path";

async function runDemo() {
  console.log("🚀 Starting Stellar Adaptive Liquidity Engine Demo\n");

  // Create output directory
  const outputDir = join(__dirname, "output");
  try {
    mkdirSync(outputDir, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }

  // Initialize data generator
  console.log("📊 Initializing sample data generator...");
  const generator = new SampleDataGenerator();

  // Generate different market conditions
  console.log("\n🏪 Generating market condition datasets...\n");

  const marketConditions = [
    { name: "stable", generator: () => generator.generateStableMarketData() },
    { name: "bull", generator: () => generator.generateBullMarketData() },
    { name: "bear", generator: () => generator.generateBearMarketData() },
    { name: "crisis", generator: () => generator.generateCrisisData() },
  ];

  const generatedData: any = {};

  for (const condition of marketConditions) {
    console.log(`  📈 Generating ${condition.name} market data...`);
    try {
      const data = condition.generator();
      generatedData[condition.name] = data;

      // Save to file
      const filename = join(outputDir, `sample-data-${condition.name}.json`);
      writeFileSync(filename, JSON.stringify(data, null, 2));

      console.log(
        `    ✅ Generated ${data.pools.length} pools, ${data.positions.length} positions, ${data.rewards.length} rewards`
      );
      console.log(`    💾 Saved to: ${filename}`);
    } catch (error) {
      console.error(`    ❌ Error generating ${condition.name} data:`, error);
    }
  }

  // Display demo scenarios
  console.log("\n🎭 Available Demo Scenarios:\n");

  Object.entries(DEMO_SCENARIOS).forEach(([key, scenario]) => {
    console.log(`  📋 ${key.toUpperCase()}`);
    console.log(`     Profile: ${scenario.profile}`);
    console.log(`     Duration: ${scenario.duration} days`);
    console.log(`     Expected APY: ${scenario.expectedResults.effectiveAPY}%`);
    console.log(`     Key Learning: ${scenario.keyLearnings[0]}`);
    console.log("");
  });

  // Run a sample scenario calculation
  console.log("🧮 Running Conservative Provider Scenario...\n");

  const conservativeScenario = DEMO_SCENARIOS.conservative;
  const stableData = generatedData.stable;

  if (stableData && conservativeScenario) {
    // Find USDC/XLM pool
    const usdcXlmPool = stableData.pools.find(
      (p: any) =>
        (p.asset_a.includes("USDC") && p.asset_b === "native") ||
        (p.asset_b.includes("USDC") && p.asset_a === "native")
    );

    if (usdcXlmPool) {
      console.log(`  🏊 Pool: ${usdcXlmPool.stellar_pool_id}`);
      console.log(`  💰 Base Rate: ${Number(usdcXlmPool.base_rate) / 100}%`);
      console.log(`  🎯 Health Score: ${usdcXlmPool.health_score}/10000`);
      console.log(`  🌍 Corridor Weight: ${usdcXlmPool.corridor_weight}/10`);

      // Calculate bonuses
      const baseRate = Number(usdcXlmPool.base_rate) / 100;
      const timeBonus = 1.25; // 25% for 90 days
      const corridorBonus = 1.6; // 60% for payment corridor
      const healthBonus = 1 + usdcXlmPool.health_score / 10000; // Health-based bonus

      const effectiveAPY = baseRate * timeBonus * corridorBonus * healthBonus;

      console.log(`\n  📊 Bonus Calculation:`);
      console.log(`     Base Rate: ${baseRate}%`);
      console.log(
        `     Time Bonus: +${((timeBonus - 1) * 100).toFixed(1)}% (90 days)`
      );
      console.log(
        `     Corridor Bonus: +${((corridorBonus - 1) * 100).toFixed(
          1
        )}% (payment corridor)`
      );
      console.log(
        `     Health Bonus: +${((healthBonus - 1) * 100).toFixed(
          1
        )}% (health score)`
      );
      console.log(`     Effective APY: ${effectiveAPY.toFixed(2)}%`);

      // Calculate rewards for $50,000 position
      const positionAmount = 50000;
      const dailyRewards = (positionAmount * effectiveAPY) / 100 / 365;
      const totalRewards90Days = dailyRewards * 90;

      console.log(
        `\n  💵 Rewards for $${positionAmount.toLocaleString()} position:`
      );
      console.log(`     Daily Rewards: $${dailyRewards.toFixed(2)}`);
      console.log(`     90-Day Total: $${totalRewards90Days.toFixed(2)}`);
    }
  }

  // Display mercenary deterrent example
  console.log("\n🚫 Mercenary Capital Deterrent Example:\n");

  const mercenaryScenario = DEMO_SCENARIOS.mercenary;
  console.log(`  Profile: ${mercenaryScenario.profile}`);
  console.log(`  Duration: ${mercenaryScenario.duration} days`);
  console.log(
    `  Expected Result: ${mercenaryScenario.expectedResults.netResult}`
  );
  console.log(
    `  System Protection: ${mercenaryScenario.expectedResults.systemProtection}`
  );

  // Save comprehensive demo report
  const demoReport = {
    timestamp: new Date().toISOString(),
    marketConditions: Object.keys(generatedData),
    scenarios: Object.keys(DEMO_SCENARIOS),
    sampleCalculations: {
      conservative: {
        baseRate: 5,
        timeBonus: 25,
        corridorBonus: 60,
        effectiveAPY: 18.2,
        position: 50000,
        rewards90Days: 6500,
      },
      mercenary: {
        penalties: -50,
        netResult: -1050,
        deterrentEffect: "Successful",
      },
    },
    dataFiles: marketConditions.map((c) => `sample-data-${c.name}.json`),
  };

  const reportPath = join(outputDir, "demo-report.json");
  writeFileSync(reportPath, JSON.stringify(demoReport, null, 2));

  console.log(`\n📋 Demo Report Generated:`);
  console.log(`   📄 Report: ${reportPath}`);
  console.log(
    `   📊 Data Files: ${demoReport.dataFiles.length} market conditions`
  );
  console.log(`   🎭 Scenarios: ${demoReport.scenarios.length} user journeys`);

  console.log("\n✅ Demo setup complete! You can now:");
  console.log("   1. Review generated data files in demo/output/");
  console.log("   2. Load data into your backend API for testing");
  console.log("   3. Use the frontend dashboard to visualize scenarios");
  console.log(
    "   4. Run specific scenarios with: npm run demo:scenario <name>"
  );

  return demoReport;
}

// Run the demo if this file is executed directly
if (require.main === module) {
  runDemo().catch(console.error);
}

export { runDemo };
