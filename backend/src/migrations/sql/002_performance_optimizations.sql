-- Migration: Performance optimizations and additional indexes
-- Created: 2024-12-19T00:01:00.000Z

-- UP
-- Add composite indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_positions_pool_amount ON positions(pool_id, amount DESC) WHERE amount > 0;
CREATE INDEX IF NOT EXISTS idx_rewards_user_claimed ON rewards(user_address, claimed, earned_at DESC);
CREATE INDEX IF NOT EXISTS idx_rewards_pool_asset ON rewards(pool_id, asset_code, claimed);

-- Add partial indexes for active data
CREATE INDEX IF NOT EXISTS idx_pools_active_health ON pools(health_score DESC, corridor_weight DESC) WHERE active = true;
CREATE INDEX IF NOT EXISTS idx_positions_active ON positions(pool_id, entry_time) WHERE amount > 0;

-- Add index for metrics aggregation queries (without time-based predicate to avoid IMMUTABLE function requirement)
CREATE INDEX IF NOT EXISTS idx_metrics_pool_date_range ON pool_metrics(pool_id, calculated_at DESC);

-- Add constraints for data integrity
ALTER TABLE pools ADD CONSTRAINT check_health_score_range 
  CHECK (health_score >= 0 AND health_score <= 10000);

ALTER TABLE pools ADD CONSTRAINT check_corridor_weight_range 
  CHECK (corridor_weight >= 1 AND corridor_weight <= 10);

ALTER TABLE pool_metrics ADD CONSTRAINT check_volatility_score_range 
  CHECK (volatility_score >= 0 AND volatility_score <= 10000);

ALTER TABLE pool_metrics ADD CONSTRAINT check_avg_slippage_range 
  CHECK (avg_slippage >= 0 AND avg_slippage <= 10000);

-- Add check constraints for amounts
ALTER TABLE positions ADD CONSTRAINT check_positive_amounts 
  CHECK (amount >= 0 AND accumulated_rewards >= 0 AND time_weighted_score >= 0);

ALTER TABLE rewards ADD CONSTRAINT check_positive_reward_amount 
  CHECK (amount > 0);

-- Add check constraint for claimed logic
ALTER TABLE rewards ADD CONSTRAINT check_claimed_logic 
  CHECK ((claimed = false AND claimed_at IS NULL) OR (claimed = true AND claimed_at IS NOT NULL));

-- DOWN
-- Remove constraints
ALTER TABLE rewards DROP CONSTRAINT IF EXISTS check_claimed_logic;
ALTER TABLE rewards DROP CONSTRAINT IF EXISTS check_positive_reward_amount;
ALTER TABLE positions DROP CONSTRAINT IF EXISTS check_positive_amounts;
ALTER TABLE pool_metrics DROP CONSTRAINT IF EXISTS check_avg_slippage_range;
ALTER TABLE pool_metrics DROP CONSTRAINT IF EXISTS check_volatility_score_range;
ALTER TABLE pools DROP CONSTRAINT IF EXISTS check_corridor_weight_range;
ALTER TABLE pools DROP CONSTRAINT IF EXISTS check_health_score_range;

-- Remove indexes
DROP INDEX IF EXISTS idx_metrics_pool_date_range;
DROP INDEX IF EXISTS idx_positions_active;
DROP INDEX IF EXISTS idx_pools_active_health;
DROP INDEX IF EXISTS idx_rewards_pool_asset;
DROP INDEX IF EXISTS idx_rewards_user_claimed;
DROP INDEX IF EXISTS idx_positions_pool_amount;