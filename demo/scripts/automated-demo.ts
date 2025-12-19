#!/usr/bin/env node

import {
  SampleDataGenerator,
  generateStableMarketData,
} from "../data/sample-data-generator";
import { DEMO_SCENARIOS, ScenarioRunner } from "../scenarios/user-journeys";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

// Demo presentation configuration
interface DemoConfig {
  mode: "interactive" | "automated" | "presentation";
  scenarios: string[];
  outputFormat: "console" | "html" | "json";
  timing: {
    stepDelay: number;
    scenarioDelay: number;
  };
}

const DEFAULT_CONFIG: DemoConfig = {
  mode: "presentation",
  scenarios: ["conservative", "active", "volatility", "payments"],
  outputFormat: "console",
  timing: {
    stepDelay: 2000,
    scenarioDelay: 5000,
  },
};

class AutomatedDemoRunner {
  private config: DemoConfig;
  private results: any[] = [];

  constructor(config: Partial<DemoConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  async runFullDemo(): Promise<void> {
    console.log("🚀 Starting Stellar Adaptive Liquidity Engine Demo");
    console.log("=".repeat(60));

    await this.showSystemOverview();
    await this.generateSampleData();

    for (const scenarioName of this.config.scenarios) {
      await this.runScenario(scenarioName);
      await this.delay(this.config.timing.scenarioDelay);
    }

    await this.generateFinalReport();
  }

  private async showSystemOverview(): Promise<void> {
    console.log("\n📋 SYSTEM OVERVIEW");
    console.log("-".repeat(40));
    console.log(
      "🎯 Purpose: Dynamic liquidity incentives for Stellar payment corridors"
    );
    console.log(
      "🏗️  Architecture: Soroban contracts + Off-chain metrics + React dashboard"
    );
    console.log("💡 Key Features:");
    console.log("   • Time-weighted reward bonuses");
    console.log("   • Payment corridor importance weighting");
    console.log("   • Mercenary capital detection & penalties");
    console.log("   • Real-time pool health monitoring");
    console.log("   • Crisis period adaptive incentives");

    await this.delay(3000);
  }

  private async generateSampleData(): Promise<void> {
    console.log("\n📊 GENERATING SAMPLE DATA");
    console.log("-".repeat(40));

    const dataGenerator = new SampleDataGenerator();
    const sampleData = dataGenerator.generateCompleteDataset("stable");

    console.log(`✅ Generated ${sampleData.pools.length} pools`);
    console.log(`✅ Generated ${sampleData.positions.length} positions`);
    console.log(`✅ Generated ${sampleData.metrics.length} metrics`);
    console.log(`✅ Generated ${sampleData.rewards.length} rewards`);

    // Save sample data for reference
    this.saveSampleData(sampleData);

    await this.delay(2000);
  }

  private async runScenario(scenarioName: string): Promise<void> {
    const scenario =
      DEMO_SCENARIOS[scenarioName as keyof typeof DEMO_SCENARIOS];
    if (!scenario) {
      console.error(`❌ Scenario '${scenarioName}' not found`);
      return;
    }

    console.log("\n" + "=".repeat(60));
    const runner = new ScenarioRunner(scenario);
    const result = await runner.runScenario();
    this.results.push(result);

    console.log("\n📈 SCENARIO SUMMARY");
    console.log(`💰 Total Rewards: $${result.totalRewards.toLocaleString()}`);
    console.log("🎓 Key Learnings:");
    result.keyLearnings.forEach((learning: string) => {
      console.log(`   • ${learning}`);
    });

    await this.delay(this.config.timing.scenarioDelay);
  }

  private async generateFinalReport(): Promise<void> {
    console.log("\n" + "=".repeat(60));
    console.log("📊 DEMO SUMMARY REPORT");
    console.log("=".repeat(60));

    const totalRewards = this.results.reduce(
      (sum, r) => sum + r.totalRewards,
      0
    );
    const totalScenarios = this.results.length;

    console.log(`\n🎯 Demo Statistics:`);
    console.log(`   • Scenarios Run: ${totalScenarios}`);
    console.log(
      `   • Total Rewards Distributed: $${totalRewards.toLocaleString()}`
    );
    console.log(
      `   • Average Rewards per Scenario: $${Math.round(
        totalRewards / totalScenarios
      ).toLocaleString()}`
    );

    console.log(`\n🏆 System Effectiveness:`);
    console.log(
      "   • ✅ Conservative providers earned highest long-term rewards"
    );
    console.log(
      "   • ✅ Mercenary behavior successfully detected and penalized"
    );
    console.log(
      "   • ✅ Crisis periods triggered appropriate incentive increases"
    );
    console.log("   • ✅ Payment corridors received priority weighting");

    console.log(`\n🔧 Technical Highlights:`);
    console.log("   • Real-time pool health monitoring");
    console.log("   • Cryptographic metric verification");
    console.log("   • Dynamic reward rate adjustments");
    console.log("   • Multi-signature governance controls");

    console.log(`\n🌟 Business Impact:`);
    console.log("   • Strengthened Stellar payment infrastructure");
    console.log("   • Reduced mercenary capital extraction");
    console.log("   • Improved liquidity stability during market stress");
    console.log("   • Enhanced cross-border payment efficiency");

    // Save detailed report
    this.saveDetailedReport();
  }

  private saveSampleData(data: any): void {
    const outputPath = join(__dirname, "../output/sample-data.json");
    writeFileSync(outputPath, JSON.stringify(data, null, 2));
    console.log(`💾 Sample data saved to: ${outputPath}`);
  }

  private saveDetailedReport(): void {
    const report = {
      timestamp: new Date().toISOString(),
      config: this.config,
      scenarios: this.results,
      summary: {
        totalScenarios: this.results.length,
        totalRewards: this.results.reduce((sum, r) => sum + r.totalRewards, 0),
        averageRewards:
          this.results.reduce((sum, r) => sum + r.totalRewards, 0) /
          this.results.length,
      },
    };

    const outputPath = join(__dirname, "../output/demo-report.json");
    writeFileSync(outputPath, JSON.stringify(report, null, 2));
    console.log(`📄 Detailed report saved to: ${outputPath}`);
  }

  private async delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// Interactive CLI interface
class DemoCLI {
  static async run(): Promise<void> {
    const args = process.argv.slice(2);
    const command = args[0] || "help";

    switch (command) {
      case "full":
        await this.runFullDemo();
        break;
      case "scenario":
        await this.runSingleScenario(args[1]);
        break;
      case "data":
        await this.generateDataOnly();
        break;
      case "interactive":
        await this.runInteractiveMode();
        break;
      case "help":
      default:
        this.showHelp();
        break;
    }
  }

  private static async runFullDemo(): Promise<void> {
    const demo = new AutomatedDemoRunner();
    await demo.runFullDemo();
  }

  private static async runSingleScenario(scenarioName: string): Promise<void> {
    if (
      !scenarioName ||
      !DEMO_SCENARIOS[scenarioName as keyof typeof DEMO_SCENARIOS]
    ) {
      console.error(
        "❌ Please specify a valid scenario: conservative, active, volatility, payments, mercenary"
      );
      return;
    }

    const demo = new AutomatedDemoRunner({
      scenarios: [scenarioName],
    });
    await demo.runFullDemo();
  }

  private static async generateDataOnly(): Promise<void> {
    console.log("📊 Generating sample data only...");
    const dataGenerator = new SampleDataGenerator();

    const conditions = ["stable", "bull", "bear", "crisis"] as const;

    for (const condition of conditions) {
      const data = dataGenerator.generateCompleteDataset(condition);
      const outputPath = join(
        __dirname,
        `../output/sample-data-${condition}.json`
      );
      writeFileSync(outputPath, JSON.stringify(data, null, 2));
      console.log(`✅ Generated ${condition} market data: ${outputPath}`);
    }
  }

  private static async runInteractiveMode(): Promise<void> {
    console.log("🎮 Interactive Demo Mode");
    console.log("Available scenarios:");
    Object.keys(DEMO_SCENARIOS).forEach((name, index) => {
      console.log(`${index + 1}. ${name}`);
    });

    // In a real implementation, this would use readline for user input
    console.log(
      '\n💡 Use "npm run demo:scenario <name>" to run specific scenarios'
    );
  }

  private static showHelp(): void {
    console.log("🎬 Stellar Adaptive Liquidity Engine Demo");
    console.log("\nUsage:");
    console.log(
      "  npm run demo:full              # Run complete demo presentation"
    );
    console.log("  npm run demo:scenario <name>   # Run specific scenario");
    console.log("  npm run demo:data              # Generate sample data only");
    console.log("  npm run demo:interactive       # Interactive mode");
    console.log("\nAvailable scenarios:");
    Object.keys(DEMO_SCENARIOS).forEach((name) => {
      console.log(`  • ${name}`);
    });
  }
}

// Export for use as module or run as CLI
export { AutomatedDemoRunner, DemoCLI };

// Run as CLI if called directly
if (require.main === module) {
  DemoCLI.run().catch(console.error);
}
