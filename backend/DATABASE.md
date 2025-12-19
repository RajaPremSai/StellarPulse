# Database Layer Documentation

## Overview

The database layer provides persistent storage for the Stellar Adaptive Liquidity Engine, implementing a PostgreSQL-based solution with proper indexing, migrations, and synchronization with on-chain contract data.

## Architecture

### Core Components

1. **Database Configuration** (`src/config/database.ts`)

   - Connection management with pooling
   - Health checks and monitoring
   - Transaction support

2. **Data Models** (`src/models/`)

   - Pool: AMM pool information and configuration
   - Position: User liquidity positions
   - PoolMetric: Real-time pool health metrics
   - Reward: Incentive rewards and claims

3. **Database Synchronization** (`src/services/database-sync.ts`)

   - Syncs contract data to database
   - Updates pool health scores
   - Handles data cleanup

4. **Migration System** (`src/migrations/`)
   - Version-controlled schema changes
   - Rollback capabilities
   - CLI management tools

## Database Schema

### Tables

#### pools

Stores AMM pool information and configuration.

```sql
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
```

#### positions

Tracks user liquidity positions in pools.

```sql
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
```

#### pool_metrics

Stores historical pool health metrics.

```sql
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
```

#### rewards

Tracks incentive rewards for users.

```sql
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
```

### Indexes

Performance-optimized indexes for common query patterns:

- `idx_pools_stellar_id`: Fast pool lookups by Stellar ID
- `idx_positions_user_pool`: User position queries
- `idx_metrics_pool_time`: Time-series metric queries
- `idx_rewards_unclaimed`: Unclaimed reward queries

## Usage

### Environment Configuration

```bash
# Database Configuration
DATABASE_URL=postgresql://username:password@localhost:5432/stellar_liquidity
DB_HOST=localhost
DB_PORT=5432
DB_NAME=stellar_liquidity
DB_USER=username
DB_PASSWORD=password
```

### Basic Operations

#### Initialize Database

```typescript
import { db } from "./config/database";

await db.initialize();
```

#### Create a Pool

```typescript
import { PoolModel } from "./models/Pool";

const pool = await PoolModel.create({
  stellar_pool_id: "pool-123",
  asset_a: "USDC",
  asset_b: "XLM",
  base_rate: 1000n,
  corridor_weight: 8,
});
```

#### Track User Position

```typescript
import { PositionModel } from "./models/Position";

const position = await PositionModel.create({
  user_address: "GUSER123...",
  pool_id: pool.id,
  amount: 50000n,
  entry_time: new Date(),
});
```

#### Record Pool Metrics

```typescript
import { PoolMetricModel } from "./models/PoolMetric";

const metric = await PoolMetricModel.create({
  pool_id: pool.id,
  liquidity_depth: 1000000n,
  volume_24h: 50000n,
  volatility_score: 2500,
  avg_slippage: 150,
  calculated_at: new Date(),
});
```

### Database Synchronization

Sync contract data to database:

```typescript
import { databaseSyncService } from "./services/database-sync";

const result = await databaseSyncService.syncFromContracts({
  pools: contractPools,
  positions: contractPositions,
  metrics: contractMetrics,
  rewards: contractRewards,
});
```

## CLI Management

### Migration Commands

```bash
# Run pending migrations
npm run db:migrate

# Check migration status
npm run db:status

# Create new migration
npm run db migration create "add_new_feature"

# Rollback migration
npm run db migration rollback 001_initial_schema
```

### Maintenance Commands

```bash
# Check database health
npm run db:health

# Update pool health scores
npm run db:sync

# Clean up old data
npm run db:cleanup --days 90

# Create backup
npm run db:backup --file backup.sql

# Restore from backup
npm run db restore backup.sql --confirm

# Performance analysis
npm run db:analyze
```

## Performance Considerations

### Indexing Strategy

1. **Primary Keys**: UUID with btree indexes
2. **Foreign Keys**: Automatic indexes on references
3. **Query Patterns**: Composite indexes for common filters
4. **Time Series**: Optimized for metric queries

### Batch Operations

Use batch operations for better performance:

```typescript
// Batch create metrics
await PoolMetricModel.batchCreate(metrics);

// Batch create rewards
await RewardModel.batchCreate(rewards);
```

### Connection Pooling

- Maximum 20 connections per pool
- 30-second idle timeout
- 2-second connection timeout

## Data Integrity

### Constraints

- Health scores: 0-10000 range
- Corridor weights: 1-10 range
- Positive amounts for positions and rewards
- Claimed logic validation for rewards

### Transactions

All critical operations use database transactions:

```typescript
await db.transaction(async (client) => {
  await PoolModel.create(poolData, client);
  await PositionModel.create(positionData, client);
});
```

## Monitoring and Maintenance

### Health Checks

The system provides comprehensive health monitoring:

- Database connectivity
- Query performance
- Table statistics
- Recent activity tracking

### Automated Cleanup

- Old metrics cleanup (configurable retention)
- Time-weighted score updates
- Orphaned data removal

### Backup Strategy

- Automated daily backups
- Point-in-time recovery support
- Backup verification procedures

## Testing

### Integration Tests

Run database integration tests:

```bash
npm run test:db
```

### Performance Tests

The test suite includes performance benchmarks:

- Batch operation timing
- Query performance validation
- Index usage verification

## Troubleshooting

### Common Issues

1. **Connection Errors**

   - Check DATABASE_URL configuration
   - Verify PostgreSQL is running
   - Check network connectivity

2. **Migration Failures**

   - Review migration logs
   - Check for conflicting schema changes
   - Verify database permissions

3. **Performance Issues**
   - Run `npm run db:analyze`
   - Check index usage statistics
   - Monitor query execution times

### Debug Mode

Enable detailed logging:

```bash
LOG_LEVEL=debug npm run dev
```

## Security

### Access Control

- Role-based database permissions
- Parameterized queries prevent SQL injection
- Connection encryption in production

### Data Protection

- Sensitive data encryption at rest
- Audit logging for critical operations
- Regular security updates

## Migration Guide

### Adding New Tables

1. Create migration file:

   ```bash
   npm run db migration create "add_new_table"
   ```

2. Edit the migration SQL:

   ```sql
   -- UP
   CREATE TABLE new_table (
     id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
     -- columns here
   );

   -- DOWN
   DROP TABLE IF EXISTS new_table;
   ```

3. Run migration:
   ```bash
   npm run db:migrate
   ```

### Modifying Existing Tables

Always use migrations for schema changes:

```sql
-- UP
ALTER TABLE pools ADD COLUMN new_field VARCHAR(255);
CREATE INDEX idx_pools_new_field ON pools(new_field);

-- DOWN
DROP INDEX IF EXISTS idx_pools_new_field;
ALTER TABLE pools DROP COLUMN IF EXISTS new_field;
```
