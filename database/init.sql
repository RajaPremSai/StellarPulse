-- Initialize database schema for Stellar Adaptive Liquidity Engine

-- Create extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Pools table
CREATE TABLE pools (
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
CREATE TABLE positions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_address VARCHAR(255) NOT NULL,
    pool_id UUID NOT NULL REFERENCES pools(id),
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
CREATE TABLE pool_metrics (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pool_id UUID NOT NULL REFERENCES pools(id),
    liquidity_depth BIGINT NOT NULL,
    volume_24h BIGINT NOT NULL,
    volatility_score INTEGER NOT NULL,
    avg_slippage INTEGER NOT NULL,
    calculated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Rewards table
CREATE TABLE rewards (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_address VARCHAR(255) NOT NULL,
    pool_id UUID NOT NULL REFERENCES pools(id),
    amount BIGINT NOT NULL,
    asset_code VARCHAR(255) NOT NULL,
    earned_at TIMESTAMP WITH TIME ZONE NOT NULL,
    claimed_at TIMESTAMP WITH TIME ZONE,
    claimed BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX idx_pools_stellar_id ON pools(stellar_pool_id);
CREATE INDEX idx_positions_user ON positions(user_address);
CREATE INDEX idx_positions_pool ON positions(pool_id);
CREATE INDEX idx_metrics_pool_time ON pool_metrics(pool_id, calculated_at DESC);
CREATE INDEX idx_rewards_user ON rewards(user_address);
CREATE INDEX idx_rewards_unclaimed ON rewards(claimed) WHERE NOT claimed;

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add triggers for updated_at
CREATE TRIGGER update_pools_updated_at BEFORE UPDATE ON pools
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_positions_updated_at BEFORE UPDATE ON positions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();