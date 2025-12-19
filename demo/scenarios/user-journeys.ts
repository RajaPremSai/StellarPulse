import {
  SampleDataGenerator,
  USER_PROFILES,
  MARKET_CONDITIONS,
} from "../data/sample-data-generator";

// Demo scenario configurations
export interface DemoScenario {
  name: string;
  description: string;
  duration: number; // days
  userProfile: keyof typeof USER_PROFILES;
  marketCondition: keyof typeof MARKET_CONDITIONS;
  steps: DemoStep[];
}

export interface DemoStep {
  day: number;
  action:
    | "provide_liquidity"
    | "withdraw_liquidity"
    | "claim_rewards"
    | "market_event";
  description: string;
  parameters?: any;
}

// Scenario 1: Conservative Long-term Provider
export const conservativeProviderJourney: DemoScenario = {
  name: "Conservative Liquidity Provider",
  description:
    "A risk-averse provider focusing on stable payment corridors with long-term commitment",
  duration: 90,
  userProfile: "conservative",
  marketCondition: "stable",
  steps: [
    {
      day: 1,
      action: "provide_liquidity",
      description: "Initial liquidity provision to USDC/XLM pool",
      parameters: {
        pool: "USDC/XLM",
        amount: 50000,
        reasoning: "High corridor importance (8/10) and stable asset pair",
      },
    },
    {
      day: 15,
      action: "provide_liquidity",
      description: "Add liquidity to EURC/XLM pool for diversification",
      parameters: {
        pool: "EURC/XLM",
        amount: 30000,
        reasoning: "European payment corridor with good stability",
      },
    },
    {
      day: 30,
      action: "claim_rewards",
      description: "First reward claim after establishing time-weighted bonus",
      parameters: {
        expectedRewards: 1250,
        timeBonus: "15% (30 days active)",
        corridorBonus: "60% (USDC/XLM weight 8)",
      },
    },
    {
      day: 45,
      action: "market_event",
      description: "Market volatility increases, but provider holds position",
      parameters: {
        volatilityIncrease: "25%",
        healthScoreImpact: "-10%",
        providerAction: "hold_steady",
      },
    },
    {
      day: 60,
      action: "claim_rewards",
      description: "Regular reward claim showing stability bonus",
      parameters: {
        expectedRewards: 2100,
        stabilityBonus: "10% (no position changes)",
        timeBonus: "25% (60 days active)",
      },
    },
    {
      day: 90,
      action: "claim_rewards",
      description: "Final reward claim demonstrating long-term benefits",
      parameters: {
        totalRewards: 6500,
        effectiveAPY: "18.2%",
        bonusesEarned: ["time_weighted", "stability", "corridor_importance"],
      },
    },
  ],
};

// Scenario 2: Active Trader with Frequent Adjustments
export const activeTraderJourney: DemoScenario = {
  name: "Active Trader",
  description:
    "A frequent trader who adjusts positions based on market conditions and reward rates",
  duration: 30,
  userProfile: "active",
  marketCondition: "bull",
  steps: [
    {
      day: 1,
      action: "provide_liquidity",
      description: "Quick entry into high-yield AQUA/XLM pool",
      parameters: {
        pool: "AQUA/XLM",
        amount: 25000,
        reasoning: "High volatility = higher potential rewards",
      },
    },
    {
      day: 3,
      action: "provide_liquidity",
      description: "Add position in yXLM/XLM for yield farming",
      parameters: {
        pool: "yXLM/XLM",
        amount: 15000,
        reasoning: "Bull market driving DeFi activity",
      },
    },
    {
      day: 7,
      action: "withdraw_liquidity",
      description: "Partial withdrawal from AQUA/XLM due to penalty concerns",
      parameters: {
        pool: "AQUA/XLM",
        amount: 10000,
        penalty: "25% (mercenary liquidity detection)",
        netRewards: 180,
      },
    },
    {
      day: 10,
      action: "provide_liquidity",
      description: "Pivot to USDC/XLM for better stability",
      parameters: {
        pool: "USDC/XLM",
        amount: 20000,
        reasoning: "Avoiding mercenary penalties, seeking corridor bonus",
      },
    },
    {
      day: 14,
      action: "claim_rewards",
      description:
        "Claim rewards but with reduced rates due to frequent changes",
      parameters: {
        expectedRewards: 420,
        penalties: ["early_withdrawal", "mercenary_detection"],
        effectiveAPY: "8.5% (reduced from base 15%)",
      },
    },
    {
      day: 21,
      action: "market_event",
      description: "Bull market peak - high volume, low volatility",
      parameters: {
        volumeIncrease: "150%",
        volatilityDecrease: "30%",
        healthScoreImprovement: "+25%",
      },
    },
    {
      day: 30,
      action: "claim_rewards",
      description: "Final claim showing impact of market timing vs. penalties",
      parameters: {
        totalRewards: 1250,
        effectiveAPY: "12.1%",
        lessonLearned: "Frequent trading reduces time-weighted bonuses",
      },
    },
  ],
};

// Scenario 3: Market Volatility Response
export const volatilityResponseJourney: DemoScenario = {
  name: "Market Volatility Response",
  description:
    "How the system responds to changing market conditions and pool health",
  duration: 45,
  userProfile: "institutional",
  marketCondition: "stable",
  steps: [
    {
      day: 1,
      action: "provide_liquidity",
      description: "Large institutional position across multiple pools",
      parameters: {
        pools: ["USDC/XLM", "EURC/XLM", "USDC/EURC"],
        amounts: [200000, 150000, 100000],
        reasoning: "Diversified exposure to payment corridors",
      },
    },
    {
      day: 10,
      action: "market_event",
      description: "Market stress begins - volatility increases",
      parameters: {
        condition: "transition_to_bear",
        volatilityIncrease: "200%",
        liquidityDecrease: "40%",
        healthScoreImpact: "-35%",
      },
    },
    {
      day: 15,
      action: "market_event",
      description: "System responds with increased incentives",
      parameters: {
        rewardRateIncrease: "80%",
        corridorBonusIncrease: "50%",
        reasoning: "Incentivize liquidity retention during stress",
      },
    },
    {
      day: 20,
      action: "claim_rewards",
      description: "Higher rewards due to crisis incentives",
      parameters: {
        expectedRewards: 4200,
        crisisBonus: "80%",
        stabilityBonus: "10% (maintained positions)",
      },
    },
    {
      day: 25,
      action: "market_event",
      description: "Market recovery begins",
      parameters: {
        condition: "recovery_phase",
        volatilityDecrease: "50%",
        liquidityIncrease: "25%",
        healthScoreImprovement: "+20%",
      },
    },
    {
      day: 35,
      action: "market_event",
      description: "Return to stable conditions",
      parameters: {
        condition: "stable",
        rewardRateNormalization: "gradual_decrease",
        healthScoreStabilization: "75%",
      },
    },
    {
      day: 45,
      action: "claim_rewards",
      description: "Final rewards showing crisis period benefits",
      parameters: {
        totalRewards: 12500,
        effectiveAPY: "22.8%",
        crisisPeriodBonus: "65% of total rewards",
      },
    },
  ],
};

// Scenario 4: Cross-Border Payment Corridor Focus
export const paymentCorridorJourney: DemoScenario = {
  name: "Cross-Border Payment Corridor",
  description:
    "Demonstrating the system's focus on real-world payment use cases",
  duration: 60,
  userProfile: "institutional",
  marketCondition: "stable",
  steps: [
    {
      day: 1,
      action: "provide_liquidity",
      description: "Focus on EUR-USD corridor for remittances",
      parameters: {
        pool: "EURC/USDC",
        amount: 500000,
        reasoning: "Direct EUR-USD pair for cross-border payments",
      },
    },
    {
      day: 7,
      action: "market_event",
      description: "Increased remittance volume from Europe to US",
      parameters: {
        volumeIncrease: "300%",
        realWorldUsage: "European workers sending money to US",
        healthScoreImprovement: "+40%",
      },
    },
    {
      day: 14,
      action: "claim_rewards",
      description: "High rewards due to real payment usage",
      parameters: {
        expectedRewards: 3500,
        usageBonus: "200% (real payment volume)",
        corridorImportance: "Critical payment infrastructure",
      },
    },
    {
      day: 21,
      action: "provide_liquidity",
      description: "Expand to XLM bridge pairs",
      parameters: {
        pools: ["EURC/XLM", "USDC/XLM"],
        amounts: [200000, 200000],
        reasoning: "Support XLM as bridge currency for lower fees",
      },
    },
    {
      day: 30,
      action: "market_event",
      description: "Major payment processor adopts Stellar",
      parameters: {
        volumeIncrease: "500%",
        newUserInflux: "10,000 new payment users",
        systemStress: "High volume, maintained stability",
      },
    },
    {
      day: 45,
      action: "claim_rewards",
      description: "Exceptional rewards for supporting payment infrastructure",
      parameters: {
        expectedRewards: 8200,
        paymentInfrastructureBonus: "300%",
        systemStabilityBonus: "50%",
      },
    },
    {
      day: 60,
      action: "claim_rewards",
      description: "Long-term benefits of payment-focused liquidity",
      parameters: {
        totalRewards: 18500,
        effectiveAPY: "28.5%",
        realWorldImpact: "Facilitated $2.5M in cross-border payments",
      },
    },
  ],
};

// Scenario 5: Mercenary Capital Detection
export const mercenaryCapitalJourney: DemoScenario = {
  name: "Mercenary Capital Detection",
  description:
    "Demonstrating how the system detects and penalizes short-term extractive behavior",
  duration: 14,
  userProfile: "mercenary",
  marketCondition: "bull",
  steps: [
    {
      day: 1,
      action: "provide_liquidity",
      description: "Large position targeting high-yield opportunity",
      parameters: {
        pool: "yXLM/XLM",
        amount: 100000,
        reasoning: "Exploit temporary high rewards in DeFi pair",
      },
    },
    {
      day: 2,
      action: "withdraw_liquidity",
      description: "Quick withdrawal after 24 hours",
      parameters: {
        amount: 50000,
        penalty: "50% (early withdrawal)",
        netRewards: -125,
        systemResponse: "Mercenary behavior detected",
      },
    },
    {
      day: 3,
      action: "provide_liquidity",
      description: "Re-enter different pool to avoid detection",
      parameters: {
        pool: "AQUA/XLM",
        amount: 80000,
        systemResponse: "Pattern recognition flags account",
      },
    },
    {
      day: 5,
      action: "withdraw_liquidity",
      description: "Another quick exit attempt",
      parameters: {
        amount: 80000,
        penalty: "75% (repeat mercenary behavior)",
        netRewards: -450,
        systemResponse: "Enhanced penalties applied",
      },
    },
    {
      day: 7,
      action: "provide_liquidity",
      description: "Attempt to game system with smaller amounts",
      parameters: {
        pool: "USDC/XLM",
        amount: 20000,
        systemResponse: "Reduced base rates for flagged account",
      },
    },
    {
      day: 14,
      action: "claim_rewards",
      description: "Final results showing system protection",
      parameters: {
        totalRewards: 150,
        totalPenalties: 1200,
        netResult: -1050,
        systemEffectiveness: "Successfully deterred mercenary behavior",
      },
    },
  ],
};

// Export all scenarios
export const DEMO_SCENARIOS = {
  conservative: conservativeProviderJourney,
  active: activeTraderJourney,
  volatility: volatilityResponseJourney,
  payments: paymentCorridorJourney,
  mercenary: mercenaryCapitalJourney,
};

// Scenario runner class
export class ScenarioRunner {
  private scenario: DemoScenario;
  private currentDay: number = 0;
  private results: any[] = [];

  constructor(scenario: DemoScenario) {
    this.scenario = scenario;
  }

  async runScenario(): Promise<any> {
    console.log(`\n🎬 Starting Demo Scenario: ${this.scenario.name}`);
    console.log(`📝 ${this.scenario.description}`);
    console.log(`⏱️  Duration: ${this.scenario.duration} days`);
    console.log(`👤 User Profile: ${this.scenario.userProfile}`);
    console.log(`📈 Market Condition: ${this.scenario.marketCondition}\n`);

    for (const step of this.scenario.steps) {
      await this.executeStep(step);
      this.results.push({
        day: step.day,
        action: step.action,
        description: step.description,
        parameters: step.parameters,
        timestamp: new Date(),
      });
    }

    return this.generateScenarioReport();
  }

  private async executeStep(step: DemoStep): Promise<void> {
    console.log(`📅 Day ${step.day}: ${step.description}`);

    switch (step.action) {
      case "provide_liquidity":
        this.simulateProvideliquidity(step);
        break;
      case "withdraw_liquidity":
        this.simulateWithdrawLiquidity(step);
        break;
      case "claim_rewards":
        this.simulateClaimRewards(step);
        break;
      case "market_event":
        this.simulateMarketEvent(step);
        break;
    }

    // Add delay for presentation effect
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  private simulateProvideliquidity(step: DemoStep): void {
    const params = step.parameters;
    if (params.pool) {
      console.log(
        `   💰 Adding $${params.amount.toLocaleString()} to ${params.pool}`
      );
      console.log(`   💡 Reasoning: ${params.reasoning}`);
    } else if (params.pools) {
      params.pools.forEach((pool: string, index: number) => {
        console.log(
          `   💰 Adding $${params.amounts[index].toLocaleString()} to ${pool}`
        );
      });
      console.log(`   💡 Reasoning: ${params.reasoning}`);
    }
  }

  private simulateWithdrawLiquidity(step: DemoStep): void {
    const params = step.parameters;
    console.log(
      `   📤 Withdrawing $${params.amount.toLocaleString()} from ${params.pool}`
    );
    if (params.penalty) {
      console.log(`   ⚠️  Penalty Applied: ${params.penalty}`);
      console.log(`   💸 Net Rewards: $${params.netRewards}`);
    }
    if (params.systemResponse) {
      console.log(`   🤖 System Response: ${params.systemResponse}`);
    }
  }

  private simulateClaimRewards(step: DemoStep): void {
    const params = step.parameters;
    console.log(
      `   🎁 Claiming Rewards: $${
        params.expectedRewards?.toLocaleString() ||
        params.totalRewards?.toLocaleString()
      }`
    );

    if (params.timeBonus) console.log(`   ⏰ Time Bonus: ${params.timeBonus}`);
    if (params.stabilityBonus)
      console.log(`   🛡️  Stability Bonus: ${params.stabilityBonus}`);
    if (params.corridorBonus)
      console.log(`   🌉 Corridor Bonus: ${params.corridorBonus}`);
    if (params.effectiveAPY)
      console.log(`   📊 Effective APY: ${params.effectiveAPY}`);
    if (params.penalties)
      console.log(`   ⚠️  Penalties: ${params.penalties.join(", ")}`);
  }

  private simulateMarketEvent(step: DemoStep): void {
    const params = step.parameters;
    console.log(`   🌊 Market Event: ${step.description}`);

    if (params.volumeIncrease)
      console.log(`   📈 Volume Change: +${params.volumeIncrease}`);
    if (params.volatilityIncrease)
      console.log(`   📊 Volatility Change: +${params.volatilityIncrease}`);
    if (params.healthScoreImpact)
      console.log(`   ❤️  Health Score Impact: ${params.healthScoreImpact}`);
    if (params.rewardRateIncrease)
      console.log(`   💎 Reward Rate Change: +${params.rewardRateIncrease}`);
  }

  private generateScenarioReport(): any {
    const totalRewards = this.results
      .filter((r) => r.action === "claim_rewards")
      .reduce(
        (sum, r) =>
          sum +
          (r.parameters?.expectedRewards || r.parameters?.totalRewards || 0),
        0
      );

    return {
      scenario: this.scenario.name,
      duration: this.scenario.duration,
      totalSteps: this.results.length,
      totalRewards,
      keyLearnings: this.extractKeyLearnings(),
      results: this.results,
    };
  }

  private extractKeyLearnings(): string[] {
    const learnings: string[] = [];

    switch (this.scenario.userProfile) {
      case "conservative":
        learnings.push(
          "Long-term positions earn significant time-weighted bonuses"
        );
        learnings.push("Payment corridor focus provides stable, high rewards");
        learnings.push(
          "Stability bonuses reward consistent liquidity provision"
        );
        break;
      case "active":
        learnings.push("Frequent position changes reduce time-weighted scores");
        learnings.push("Mercenary behavior detection applies penalties");
        learnings.push("Market timing can offset some penalty impacts");
        break;
      case "institutional":
        learnings.push("Large positions benefit from crisis period bonuses");
        learnings.push("Diversification across corridors reduces risk");
        learnings.push("System rewards liquidity during market stress");
        break;
      case "mercenary":
        learnings.push(
          "System effectively detects and penalizes extractive behavior"
        );
        learnings.push("Repeated mercenary actions face escalating penalties");
        learnings.push("Short-term strategies are economically discouraged");
        break;
    }

    return learnings;
  }
}

export default DEMO_SCENARIOS;
