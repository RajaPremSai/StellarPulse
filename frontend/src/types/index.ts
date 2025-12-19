// Core data types for the Stellar Adaptive Liquidity Engine

export interface AssetPair {
  assetA: string;
  assetB: string;
  assetACode: string;
  assetBCode: string;
}

export interface PoolData {
  id: string;
  assetPair: AssetPair;
  currentAPY: number;
  liquidityDepth: number;
  volume24h: number;
  healthScore: number;
  corridorImportance: number;
  baseRate: number;
  totalLiquidity: number;
  active: boolean;
  lastUpdate: string;
  userPosition?: UserPosition;
}

export interface UserPosition {
  id: string;
  poolId: string;
  amount: number;
  entryTime: string;
  lastClaim: string;
  accumulatedRewards: number;
  timeWeightedScore: number;
  estimatedAPY: number;
}

export interface PoolMetrics {
  liquidityDepth: number;
  volume24h: number;
  volatilityScore: number;
  avgSlippage: number;
  timestamp: string;
}

export interface RewardData {
  id: string;
  userAddress: string;
  poolId: string;
  amount: number;
  assetCode: string;
  earnedAt: string;
  claimedAt?: string;
  claimed: boolean;
}

export interface PoolHealthBreakdown {
  liquidityScore: number;
  volumeScore: number;
  stabilityScore: number;
  efficiencyScore: number;
  overallScore: number;
  weights: {
    liquidity: number;
    volume: number;
    stability: number;
    efficiency: number;
  };
}

export interface SortOption {
  key: keyof PoolData;
  label: string;
  direction: "asc" | "desc";
}

export interface FilterOptions {
  minAPY?: number;
  maxAPY?: number;
  minLiquidity?: number;
  corridorImportance?: number[];
  assetCodes?: string[];
  hasUserPosition?: boolean;
}

// Wallet integration types
export interface WalletState {
  isConnected: boolean;
  publicKey: string | null;
  isLoading: boolean;
  error: string | null;
}

export interface AssetBalance {
  assetCode: string;
  assetIssuer?: string;
  balance: string;
  limit?: string;
  isNative?: boolean;
}

export interface TransactionResult {
  hash: string;
  success: boolean;
  error?: string;
}

// Transparency and explanation types
export interface RewardCalculationStep {
  description: string;
  value: number;
  displayValue: string;
  formula: string;
  reasoning: string;
}

export interface RewardCalculationBreakdown {
  inputParameters: {
    liquidityAmount: number;
    poolId: string;
    assetPair: string;
    calculationTime: string;
  };
  step1_baseRate: RewardCalculationStep;
  step2_corridorMultiplier: RewardCalculationStep & {
    corridorWeight: number;
    multiplier: number;
  };
  step3_healthMultiplier: RewardCalculationStep & {
    healthScore: number;
    normalizedScore: number;
    multiplier: number;
    healthBreakdown: PoolHealthBreakdown;
  };
  step4_timeBonus: RewardCalculationStep & {
    daysActive: number;
    dailyIncrease: number;
    maxBonus: number;
    calculatedBonus: number;
    multiplier: number;
  };
  step5_stabilityBonus: RewardCalculationStep & {
    threshold: number;
    bonus: number;
    qualifies: boolean;
    multiplier: number;
  };
  finalCalculation: {
    formula: string;
    components: {
      baseRate: number;
      corridorMultiplier: number;
      healthMultiplier: number;
      timeMultiplier: number;
      stabilityMultiplier: number;
    };
    result: {
      annualPercentageYield: number;
      displayValue: string;
      estimatedDailyRewards: number;
      estimatedMonthlyRewards: number;
      estimatedAnnualRewards: number;
    };
  };
}

export interface APYScenario {
  name: string;
  description: string;
  parameters: {
    baseRate: number;
    corridorMultiplier: number;
    healthMultiplier: number;
    timeBonus: number;
    stabilityBonus: number;
  };
  results: {
    apy: number;
    apyDisplay: string;
    dailyRewards: number;
    monthlyRewards: number;
    totalRewards: number;
    projectedValue: number;
  };
}

export interface SensitivityAnalysisPoint {
  healthScore?: number;
  healthDisplay?: string;
  months?: number;
  days?: number;
  timeBonus?: number;
  stabilityBonus?: number;
  apy: number;
  apyDisplay: string;
}

export interface HistoricalDataPoint {
  timestamp: string;
  date: string;
  apy: number;
  healthScore: number;
  liquidityDepth: number;
  volume24h: number;
  volatilityScore: number;
  avgSlippage: number;
  totalRewardsDistributed: number;
}

export interface TrendAnalysis {
  apyTrend: {
    direction: "up" | "down" | "stable";
    change: number;
    changeDisplay: string;
    period: string;
  };
  healthTrend: {
    direction: "up" | "down" | "stable";
    change: number;
    changeDisplay: string;
    period: string;
  };
  liquidityTrend: {
    direction: "up" | "down" | "stable";
    change: number;
    changeDisplay: string;
    period: string;
  };
  insights: string[];
}

export interface TooltipContent {
  title: string;
  description: string;
  formula?: string;
  example?: string;
  learnMoreUrl?: string;
  relatedTerms?: string[];
}
