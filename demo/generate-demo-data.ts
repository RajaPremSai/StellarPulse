#!/usr/bin/env ts-node

// Simple demo data generator for testing
interface DemoPool {
  id: string;
  name: string;
  assetA: string;
  assetB: string;
  baseAPY: number;
  corridorBonus: number;
  healthScore: number;
  totalLiquidity: number;
  volume24h: number;
}

interface DemoUser {
  address: string;
  name: string;
  type:
    | "conservative"
    | "mercenary"
    | "crisis_survivor"
    | "payment_facilitator";
  positions: DemoPosition[];
}

interface DemoPosition {
  poolId: string;
  amount: number;
  entryDate: string;
  daysActive: number;
  effectiveAPY: number;
  totalRewards: number;
  status: "active" | "withdrawn";
}

// Generate demo pools
const demoPools: DemoPool[] = [
  {
    id: "pool_usdc_xlm_001",
    name: "USDC/XLM Payment Corridor",
    assetA: "USDC",
    assetB: "XLM",
    baseAPY: 5.0,
    corridorBonus: 60,
    healthScore: 8500,
    totalLiquidity: 850000,
    volume24h: 125000,
  },
  {
    id: "pool_eurc_usdc_002",
    name: "EURC/USDC Cross-Border",
    assetA: "EURC",
    assetB: "USDC",
    baseAPY: 4.5,
    corridorBonus: 150,
    healthScore: 8800,
    totalLiquidity: 720000,
    volume24h: 95000,
  },
  {
    id: "pool_xlm_usdc_003",
    name: "XLM/USDC Native Bridge",
    assetA: "XLM",
    assetB: "USDC",
    baseAPY: 4.8,
    corridorBonus: 40,
    healthScore: 8200,
    totalLiquidity: 650000,
    volume24h: 78000,
  },
  {
    id: "pool_aqua_xlm_004",
    name: "AQUA/XLM DeFi Pair",
    assetA: "AQUA",
    assetB: "XLM",
    baseAPY: 6.2,
    corridorBonus: 20,
    healthScore: 7500,
    totalLiquidity: 420000,
    volume24h: 65000,
  },
];

// Generate demo users with different scenarios
const demoUsers: DemoUser[] = [
  {
    address: "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU",
    name: "Alice Thompson (Conservative Provider)",
    type: "conservative",
    positions: [
      {
        poolId: "pool_usdc_xlm_001",
        amount: 50000,
        entryDate: "2024-09-20",
        daysActive: 90,
        effectiveAPY: 18.2,
        totalRewards: 2246.58,
        status: "active",
      },
    ],
  },
  {
    address: "GDMERCENARYTRADER123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    name: "Bob Martinez (Mercenary Trader)",
    type: "mercenary",
    positions: [
      {
        poolId: "pool_usdc_xlm_001",
        amount: 25000,
        entryDate: "2024-12-01",
        daysActive: 7,
        effectiveAPY: -8.4,
        totalRewards: -48.42,
        status: "withdrawn",
      },
      {
        poolId: "pool_eurc_usdc_002",
        amount: 30000,
        entryDate: "2024-12-10",
        daysActive: 7,
        effectiveAPY: -12.1,
        totalRewards: -62.5,
        status: "withdrawn",
      },
    ],
  },
  {
    address: "GCRISISSURVIVORDAVIS789ABCDEFGHIJKLMNOPQRSTUVWXYZ123",
    name: "Carol Davis (Crisis Survivor)",
    type: "crisis_survivor",
    positions: [
      {
        poolId: "pool_usdc_xlm_001",
        amount: 75000,
        entryDate: "2024-11-01",
        daysActive: 45,
        effectiveAPY: 22.8,
        totalRewards: 1847.26,
        status: "active",
      },
    ],
  },
  {
    address: "GDPAYMENTFACILITATORKIM456ABCDEFGHIJKLMNOPQRSTUVWXYZ",
    name: "David Kim (Payment Facilitator)",
    type: "payment_facilitator",
    positions: [
      {
        poolId: "pool_eurc_usdc_002",
        amount: 100000,
        entryDate: "2024-08-15",
        daysActive: 120,
        effectiveAPY: 28.5,
        totalRewards: 9342.47,
        status: "active",
      },
    ],
  },
];

// Generate market conditions
const marketConditions = {
  currentMode: "stable",
  volatility: 25,
  liquidityIndex: 8200,
  crisisThreshold: 30,
  totalLiquidity: demoPools.reduce((sum, pool) => sum + pool.totalLiquidity, 0),
  activeProviders: demoUsers.length,
  averageHealthScore: Math.round(
    demoPools.reduce((sum, pool) => sum + pool.healthScore, 0) /
      demoPools.length
  ),
};

// Generate demo data object
const demoData = {
  pools: demoPools,
  users: demoUsers,
  marketConditions,
  scenarios: {
    conservative: {
      name: "Conservative Provider Journey",
      user: demoUsers[0],
      description: "Long-term stable liquidity provision with maximum bonuses",
      keyMetrics: {
        effectiveAPY: "18.2%",
        totalRewards: "$2,246.58",
        improvement: "264% vs traditional AMM",
      },
    },
    mercenary: {
      name: "Mercenary Capital Deterrent",
      user: demoUsers[1],
      description: "Short-term extraction attempts result in negative returns",
      keyMetrics: {
        effectiveAPY: "-8.4%",
        totalLoss: "$48.42",
        deterrentEffect: "Successfully prevented value extraction",
      },
    },
    crisis: {
      name: "Crisis Response System",
      user: demoUsers[2],
      description:
        "Maintained liquidity during market crisis with bonus rewards",
      keyMetrics: {
        crisisAPY: "22.8%",
        bonusRewards: "+80% during crisis",
        liquidityRetention: "167% better than industry average",
      },
    },
    payment: {
      name: "Payment Corridor Focus",
      user: demoUsers[3],
      description: "Real-world payment facilitation with maximum incentives",
      keyMetrics: {
        effectiveAPY: "28.5%",
        paymentsEnabled: "€720,000",
        businessesServed: "156 companies",
      },
    },
  },
  metadata: {
    generatedAt: new Date().toISOString(),
    version: "1.0.0",
    description: "Demo data for Stellar Adaptive Liquidity Engine testing",
  },
};

console.log("🚀 Generating Stellar Adaptive Liquidity Engine Demo Data...");
console.log("📊 Pools:", demoPools.length);
console.log("👥 Users:", demoUsers.length);
console.log(
  "💰 Total Liquidity:",
  `$${marketConditions.totalLiquidity.toLocaleString()}`
);
console.log(
  "📈 Average Health Score:",
  `${marketConditions.averageHealthScore}/10,000`
);
console.log("");
console.log("✅ Demo data generated successfully!");
console.log("");
console.log("Available scenarios:");
Object.entries(demoData.scenarios).forEach(([key, scenario]) => {
  console.log(`  • ${scenario.name}: ${scenario.keyMetrics.effectiveAPY} APY`);
});

// Write to output file
console.log(JSON.stringify(demoData, null, 2));
