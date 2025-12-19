-- Migration: Initial database schema
-- Created: 2024-12-19T00:00:00.000Z

-- UP
-- Create extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Pools table
CREATE TABLE IF NOT EXISTS pools (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    stellar_pool_id VARCHAR(255) UNIQUE NOT NULL,
    asset_a VARCHAR(255) NOT NULL,
    asset_b VARCHAR(255) NOT NULL,
    base_rate BIGINT NOT NULL DEFAULT 0,
    corridor_weight INTEGER NOT NULL DEFAULT 5,
    total_liquidity BIGINT NOT NULL DEFAULT 0,
    health_score INTEGER NOT NULL DEFAULT 5000,
    active BOOLEAN NOT NULL DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Positions table
CREATE TABLE IF NOT EXISTS positions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_address VARCHAR(255) NOT NULL,
    pool_id UUID NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
    amount BIGINT NOT NULL DEFAULT 0,
    entry_time TIMESTAMP WITH TIME ZONE NOT NULL,
    last_claim TIMESTAMP WITH TIME ZONE,
    accumulated_rewards BIGINT NOT NULL DEFAULT 0,
    time_weighted_score BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_address, pool_id)
);

-- Pool metrics table
CREATE TABLE IF NOT EXISTS pool_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pool_id UUID NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
    liquidity_depth BIGINT NOT NULL,
    volume_24h BIGINT NOT NULL,
    volatility_score INTEGER NOT NULL,
    avg_slippage INTEGER NOT NULL,
    calculated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Rewards table
CREATE TABLE IF NOT EXISTS rewards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_address VARCHAR(255) NOT NULL,
    pool_id UUID NOT NULL REFERENCES pools(id) ON DELETE CASCADE,
    amount BIGINT NOT NULL,
    asset_code VARCHAR(255) NOT NULL,
    earned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    claimed_at TIMESTAMP WITH TIME ZONE,
    claimed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_pools_stellar_id ON pools(stellar_pool_id);
CREATE INDEX IF NOT EXISTS idx_pools_active ON pools(active);
CREATE INDEX IF NOT EXISTS idx_pools_health_score ON pools(health_score DESC);

CREATE INDEX IF NOT EXISTS idx_positions_user ON positions(user_address);
CREATE INDEX IF NOT EXISTS idx_positions_pool ON positions(pool_id);
CREATE INDEX IF NOT EXISTS idx_positions_user_pool ON positions(user_address, pool_id);
CREATE INDEX IF NOT EXISTS idx_positions_amount ON positions(amount) WHERE amount > 0;

CREATE INDEX IF NOT EXISTS idx_metrics_pool_time ON pool_metrics(pool_id, calculated_at DESC);
CREATE INDEX IF NOT EXISTS idx_metrics_calculated_at ON pool_metrics(calculated_at DESC);

CREATE INDEX IF NOT EXISTS idx_rewards_user ON rewards(user_address);
CREATE INDEX IF NOT EXISTS idx_rewards_pool ON rewards(pool_id);
CREATE INDEX IF NOT EXISTS idx_rewards_unclaimed ON rewards(claimed, user_address) WHERE NOT claimed;
CREATE INDEX IF NOT EXISTS idx_rewards_earned_at ON rewards(earned_at DESC);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers for updated_at
DROP TRIGGER IF EXISTS update_pools_updated_at ON pools;
CREATE TRIGGER update_pools_updated_at BEFORE UPDATE ON pools
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_positions_updated_at ON positions;
CREATE TRIGGER update_positions_updated_at BEFORE UPDATE ON positions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- DOWN
-- Drop triggers
DROP TRIGGER IF EXISTS update_pools_updated_at ON pools;
DROP TRIGGER IF EXISTS update_positions_updated_at ON positions;

-- Drop function
DROP FUNCTION IF EXISTS update_updated_at_column();

-- Drop indexes
DROP INDEX IF EXISTS idx_rewards_earned_at;
DROP INDEX IF EXISTS idx_rewards_unclaimed;
DROP INDEX IF EXISTS idx_rewards_pool;
DROP INDEX IF EXISTS idx_rewards_user;
DROP INDEX IF EXISTS idx_metrics_calculated_at;
DROP INDEX IF EXISTS idx_metrics_pool_time;
DROP INDEX IF EXISTS idx_positions_amount;
DROP INDEX IF EXISTS idx_positions_user_pool;
DROP INDEX IF EXISTS idx_positions_pool;
DROP INDEX IF EXISTS idx_positions_user;
DROP INDEX IF EXISTS idx_pools_health_score;
DROP INDEX IF EXISTS idx_pools_active;
DROP INDEX IF EXISTS idx_pools_stellar_id;

-- Drop tables (in reverse order due to foreign keys)
DROP TABLE IF EXISTS rewards;
DROP TABLE IF EXISTS pool_metrics;
DROP TABLE IF EXISTS positions;
DROP TABLE IF EXISTS pools;

-- Drop extension
DROP EXTENSION IF EXISTS "uuid-ossp";