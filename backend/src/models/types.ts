// Core data types for the Stellar Adaptive Liquidity Engine

export interface Pool {
  id: string;
  stellar_pool_id: string;
  asset_a: string;
  asset_b: string;
  base_rate: bigint;
  corridor_weight: number;
  total_liquidity: bigint;
  health_score: number;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

export interface CreatePoolData {
  stellar_pool_id: string;
  asset_a: string;
  asset_b: string;
  base_rate: bigint;
  corridor_weight: number;
  total_liquidity?: bigint;
  health_score?: number;
  active?: boolean;
}

export interface UpdatePoolData {
  base_rate?: bigint;
  corridor_weight?: number;
  total_liquidity?: bigint;
  health_score?: number;
  active?: boolean;
}

export interface Position {
  id: string;
  user_address: string;
  pool_id: string;
  amount: bigint;
  entry_time: Date;
  last_claim: Date | null;
  accumulated_rewards: bigint;
  time_weighted_score: bigint;
  created_at: Date;
  updated_at: Date;
}

export interface CreatePositionData {
  user_address: string;
  pool_id: string;
  amount: bigint;
  entry_time: Date;
  last_claim?: Date;
  accumulated_rewards?: bigint;
  time_weighted_score?: bigint;
}

export interface UpdatePositionData {
  amount?: bigint;
  last_claim?: Date;
  accumulated_rewards?: bigint;
  time_weighted_score?: bigint;
}

export interface PoolMetric {
  id: string;
  pool_id: string;
  liquidity_depth: bigint;
  volume_24h: bigint;
  volatility_score: number;
  avg_slippage: number;
  calculated_at: Date;
  created_at: Date;
}

export interface CreatePoolMetricData {
  pool_id: string;
  liquidity_depth: bigint;
  volume_24h: bigint;
  volatility_score: number;
  avg_slippage: number;
  calculated_at: Date;
}

export interface Reward {
  id: string;
  user_address: string;
  pool_id: string;
  amount: bigint;
  asset_code: string;
  earned_at: Date;
  claimed_at: Date | null;
  claimed: boolean;
  created_at: Date;
}

export interface CreateRewardData {
  user_address: string;
  pool_id: string;
  amount: bigint;
  asset_code: string;
  earned_at: Date;
  claimed?: boolean;
  claimed_at?: Date;
}

export interface UpdateRewardData {
  claimed?: boolean;
  claimed_at?: Date;
}

// Query filters and pagination
export interface PaginationOptions {
  limit?: number;
  offset?: number;
  order_by?: string;
  order_direction?: "ASC" | "DESC";
}

export interface PoolFilters extends PaginationOptions {
  active?: boolean;
  asset_a?: string;
  asset_b?: string;
  min_health_score?: number;
  max_health_score?: number;
}

export interface PositionFilters extends PaginationOptions {
  user_address?: string;
  pool_id?: string;
  min_amount?: bigint;
  has_rewards?: boolean;
}

export interface MetricFilters extends PaginationOptions {
  pool_id?: string;
  from_date?: Date;
  to_date?: Date;
}

export interface RewardFilters extends PaginationOptions {
  user_address?: string;
  pool_id?: string;
  claimed?: boolean;
  asset_code?: string;
  from_date?: Date;
  to_date?: Date;
}

// Aggregated data types
export interface PoolWithMetrics extends Pool {
  latest_metrics?: PoolMetric;
  total_positions?: number;
  total_rewards?: bigint;
}

export interface UserPositionSummary {
  user_address: string;
  total_positions: number;
  total_liquidity: bigint;
  total_rewards: bigint;
  unclaimed_rewards: bigint;
  pools: Array<{
    pool_id: string;
    stellar_pool_id: string;
    asset_pair: string;
    position: Position;
    unclaimed_amount: bigint;
  }>;
}

export interface PoolAnalytics {
  pool_id: string;
  stellar_pool_id: string;
  asset_pair: string;
  current_health_score: number;
  avg_health_score_7d: number;
  total_liquidity: bigint;
  total_providers: number;
  total_rewards_distributed: bigint;
  apy_estimate: number;
  metrics_history: PoolMetric[];
}
