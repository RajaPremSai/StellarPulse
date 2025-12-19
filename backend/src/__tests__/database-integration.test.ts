import { db } from "../config/database";
import { PoolModel } from "../models/Pool";
import { PositionModel } from "../models/Position";
import { PoolMetricModel } from "../models/PoolMetric";
import { RewardModel } from "../models/Reward";
import { databaseSyncService } from "../services/database-sync";
import { migrationRunner } from "../migrations/migration-runner";

describe("Database Integration Tests", () => {
  beforeAll(async () => {
    // Initialize database connection
    await db.initialize();

    // Run migrations to ensure clean state
    await migrationRunner.runMigrations();
  });

  afterAll(async () => {
    // Clean up test data
    await db.query(
      "TRUNCATE TABLE rewards, pool_metrics, positions, pools RESTART IDENTITY CASCADE"
    );
    await db.close();
  });

  beforeEach(async () => {
    // Clean up before each test
    await db.query(
      "TRUNCATE TABLE rewards, pool_metrics, positions, pools RESTART IDENTITY CASCADE"
    );
  });

  describe("Pool Model", () => {
    test("should create and retrieve a pool", async () => {
      const poolData = {
        stellar_pool_id: "test-pool-1",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
        total_liquidity: 1000000n,
        health_score: 7500,
      };

      const createdPool = await PoolModel.create(poolData);
      expect(createdPool.id).toBeDefined();
      expect(createdPool.stellar_pool_id).toBe(poolData.stellar_pool_id);
      expect(createdPool.base_rate).toBe(poolData.base_rate);

      const retrievedPool = await PoolModel.findById(createdPool.id);
      expect(retrievedPool).not.toBeNull();
      expect(retrievedPool!.stellar_pool_id).toBe(poolData.stellar_pool_id);
    });

    test("should update pool data", async () => {
      const pool = await PoolModel.create({
        stellar_pool_id: "test-pool-2",
        asset_a: "EURC",
        asset_b: "XLM",
        base_rate: 500n,
        corridor_weight: 5,
      });

      const updatedPool = await PoolModel.update(pool.id, {
        health_score: 8000,
        total_liquidity: 2000000n,
      });

      expect(updatedPool).not.toBeNull();
      expect(updatedPool!.health_score).toBe(8000);
      expect(updatedPool!.total_liquidity).toBe(2000000n);
    });

    test("should find pools with filters", async () => {
      await PoolModel.create({
        stellar_pool_id: "pool-active",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
        active: true,
      });

      await PoolModel.create({
        stellar_pool_id: "pool-inactive",
        asset_a: "EURC",
        asset_b: "XLM",
        base_rate: 500n,
        corridor_weight: 5,
        active: false,
      });

      const activePools = await PoolModel.findMany({ active: true });
      expect(activePools).toHaveLength(1);
      expect(activePools[0].stellar_pool_id).toBe("pool-active");

      const usdcPools = await PoolModel.findMany({ asset_a: "USDC" });
      expect(usdcPools).toHaveLength(1);
    });
  });

  describe("Position Model", () => {
    let testPool: any;

    beforeEach(async () => {
      testPool = await PoolModel.create({
        stellar_pool_id: "test-pool-positions",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
      });
    });

    test("should create and retrieve positions", async () => {
      const positionData = {
        user_address: "GTEST1234567890ABCDEF",
        pool_id: testPool.id,
        amount: 50000n,
        entry_time: new Date(),
        accumulated_rewards: 1000n,
      };

      const position = await PositionModel.create(positionData);
      expect(position.id).toBeDefined();
      expect(position.amount).toBe(positionData.amount);

      const retrieved = await PositionModel.findByUserAndPool(
        positionData.user_address,
        testPool.id
      );
      expect(retrieved).not.toBeNull();
      expect(retrieved!.amount).toBe(positionData.amount);
    });

    test("should upsert positions on conflict", async () => {
      const userAddress = "GTEST1234567890ABCDEF";

      // Create initial position
      await PositionModel.create({
        user_address: userAddress,
        pool_id: testPool.id,
        amount: 50000n,
        entry_time: new Date(),
      });

      // Update same position (should upsert)
      const updatedPosition = await PositionModel.create({
        user_address: userAddress,
        pool_id: testPool.id,
        amount: 75000n,
        entry_time: new Date(),
        accumulated_rewards: 2000n,
      });

      expect(updatedPosition.amount).toBe(75000n);
      expect(updatedPosition.accumulated_rewards).toBe(2000n);

      // Verify only one position exists
      const positions = await PositionModel.findMany({
        user_address: userAddress,
      });
      expect(positions).toHaveLength(1);
    });

    test("should get user position summary", async () => {
      const userAddress = "GTEST1234567890ABCDEF";

      // Create position
      await PositionModel.create({
        user_address: userAddress,
        pool_id: testPool.id,
        amount: 100000n,
        entry_time: new Date(),
        accumulated_rewards: 5000n,
      });

      // Create some rewards
      await RewardModel.create({
        user_address: userAddress,
        pool_id: testPool.id,
        amount: 1000n,
        asset_code: "USDC",
        earned_at: new Date(),
        claimed: false,
      });

      const summary = await PositionModel.getUserSummary(userAddress);
      expect(summary).not.toBeNull();
      expect(summary!.total_positions).toBe(1);
      expect(summary!.total_liquidity).toBe(100000n);
      expect(summary!.unclaimed_rewards).toBe(1000n);
    });
  });

  describe("Pool Metrics Model", () => {
    let testPool: any;

    beforeEach(async () => {
      testPool = await PoolModel.create({
        stellar_pool_id: "test-pool-metrics",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
      });
    });

    test("should create and retrieve metrics", async () => {
      const metricData = {
        pool_id: testPool.id,
        liquidity_depth: 1000000n,
        volume_24h: 50000n,
        volatility_score: 2500,
        avg_slippage: 150,
        calculated_at: new Date(),
      };

      const metric = await PoolMetricModel.create(metricData);
      expect(metric.id).toBeDefined();
      expect(metric.liquidity_depth).toBe(metricData.liquidity_depth);

      const latest = await PoolMetricModel.findLatestForPool(testPool.id);
      expect(latest).not.toBeNull();
      expect(latest!.id).toBe(metric.id);
    });

    test("should batch create metrics", async () => {
      const metrics = [
        {
          pool_id: testPool.id,
          liquidity_depth: 1000000n,
          volume_24h: 50000n,
          volatility_score: 2500,
          avg_slippage: 150,
          calculated_at: new Date(Date.now() - 3600000), // 1 hour ago
        },
        {
          pool_id: testPool.id,
          liquidity_depth: 1100000n,
          volume_24h: 55000n,
          volatility_score: 2300,
          avg_slippage: 140,
          calculated_at: new Date(),
        },
      ];

      const created = await PoolMetricModel.batchCreate(metrics);
      expect(created).toHaveLength(2);

      const history = await PoolMetricModel.getHistoryForPool(testPool.id, 1);
      expect(history).toHaveLength(2);
    });

    test("should calculate average metrics", async () => {
      // Create multiple metrics
      const baseTime = new Date();
      for (let i = 0; i < 5; i++) {
        await PoolMetricModel.create({
          pool_id: testPool.id,
          liquidity_depth: BigInt(1000000 + i * 100000),
          volume_24h: BigInt(50000 + i * 5000),
          volatility_score: 2500 + i * 100,
          avg_slippage: 150 + i * 10,
          calculated_at: new Date(baseTime.getTime() - i * 3600000),
        });
      }

      const averages = await PoolMetricModel.getAverageMetrics(testPool.id, 7);
      expect(averages).not.toBeNull();
      expect(averages!.avg_liquidity_depth).toBeGreaterThan(0n);
      expect(averages!.avg_volume_24h).toBeGreaterThan(0n);
    });
  });

  describe("Reward Model", () => {
    let testPool: any;

    beforeEach(async () => {
      testPool = await PoolModel.create({
        stellar_pool_id: "test-pool-rewards",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
      });
    });

    test("should create and manage rewards", async () => {
      const userAddress = "GTEST1234567890ABCDEF";

      const rewardData = {
        user_address: userAddress,
        pool_id: testPool.id,
        amount: 5000n,
        asset_code: "USDC",
        earned_at: new Date(),
      };

      const reward = await RewardModel.create(rewardData);
      expect(reward.id).toBeDefined();
      expect(reward.claimed).toBe(false);

      // Mark as claimed
      const claimed = await RewardModel.markAsClaimed([reward.id]);
      expect(claimed).toHaveLength(1);
      expect(claimed[0].claimed).toBe(true);
      expect(claimed[0].claimed_at).not.toBeNull();
    });

    test("should get unclaimed rewards summary", async () => {
      const userAddress = "GTEST1234567890ABCDEF";

      // Create multiple rewards
      await RewardModel.batchCreate([
        {
          user_address: userAddress,
          pool_id: testPool.id,
          amount: 1000n,
          asset_code: "USDC",
          earned_at: new Date(),
        },
        {
          user_address: userAddress,
          pool_id: testPool.id,
          amount: 2000n,
          asset_code: "USDC",
          earned_at: new Date(),
        },
        {
          user_address: userAddress,
          pool_id: testPool.id,
          amount: 500n,
          asset_code: "XLM",
          earned_at: new Date(),
        },
      ]);

      const summary = await RewardModel.getUnclaimedSummaryForUser(userAddress);
      expect(summary.total_unclaimed).toBe(3500n);
      expect(summary.by_asset).toHaveLength(2);

      const usdcReward = summary.by_asset.find((a) => a.asset_code === "USDC");
      expect(usdcReward?.amount).toBe(3000n);
      expect(usdcReward?.count).toBe(2);
    });

    test("should get reward statistics", async () => {
      const userAddress = "GTEST1234567890ABCDEF";

      // Create and claim some rewards
      const rewards = await RewardModel.batchCreate([
        {
          user_address: userAddress,
          pool_id: testPool.id,
          amount: 1000n,
          asset_code: "USDC",
          earned_at: new Date(),
        },
        {
          user_address: userAddress,
          pool_id: testPool.id,
          amount: 2000n,
          asset_code: "USDC",
          earned_at: new Date(),
        },
      ]);

      // Claim first reward
      await RewardModel.markAsClaimed([rewards[0].id]);

      const stats = await RewardModel.getRewardStatistics(testPool.id);
      expect(stats.total_rewards_distributed).toBe(3000n);
      expect(stats.total_rewards_claimed).toBe(1000n);
      expect(stats.total_rewards_unclaimed).toBe(2000n);
      expect(stats.unique_recipients).toBe(1);
    });
  });

  describe("Database Sync Service", () => {
    test("should sync contract data to database", async () => {
      const contractData = {
        pools: [
          {
            stellar_pool_id: "contract-pool-1",
            asset_a: "USDC",
            asset_b: "XLM",
            base_rate: 1500n,
            corridor_weight: 9,
            total_liquidity: 2000000n,
            health_score: 8500,
            active: true,
          },
        ],
        positions: [
          {
            user_address: "GCONTRACT123456789",
            pool_id: "contract-pool-1", // This will be mapped to DB pool ID
            amount: 100000n,
            entry_time: new Date(),
            accumulated_rewards: 5000n,
            time_weighted_score: 150000n,
          },
        ],
        metrics: [
          {
            pool_id: "contract-pool-1",
            liquidity_depth: 2000000n,
            volume_24h: 100000n,
            volatility_score: 2000,
            avg_slippage: 100,
            calculated_at: new Date(),
          },
        ],
      };

      const result = await databaseSyncService.syncFromContracts(contractData);

      expect(result.pools_synced).toBe(1);
      expect(result.positions_synced).toBe(1);
      expect(result.metrics_synced).toBe(1);
      expect(result.errors).toHaveLength(0);

      // Verify data was synced
      const pool = await PoolModel.findByStellarId("contract-pool-1");
      expect(pool).not.toBeNull();
      expect(pool!.base_rate).toBe(1500n);

      const position = await PositionModel.findByUserAndPool(
        "GCONTRACT123456789",
        pool!.id
      );
      expect(position).not.toBeNull();
      expect(position!.amount).toBe(100000n);
    });

    test("should update pool health scores", async () => {
      // Create pool and metrics
      const pool = await PoolModel.create({
        stellar_pool_id: "health-test-pool",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
        health_score: 5000,
      });

      await PoolMetricModel.create({
        pool_id: pool.id,
        liquidity_depth: 5000000n,
        volume_24h: 200000n,
        volatility_score: 1500,
        avg_slippage: 80,
        calculated_at: new Date(),
      });

      const updatedCount = await databaseSyncService.syncPoolHealthScores();
      expect(updatedCount).toBe(1);

      const updatedPool = await PoolModel.findById(pool.id);
      expect(updatedPool!.health_score).not.toBe(5000); // Should be recalculated
    });
  });

  describe("Database Performance", () => {
    test("should handle large batch operations efficiently", async () => {
      // Create a pool for testing
      const pool = await PoolModel.create({
        stellar_pool_id: "performance-test-pool",
        asset_a: "USDC",
        asset_b: "XLM",
        base_rate: 1000n,
        corridor_weight: 8,
      });

      // Test batch metric creation
      const metrics = Array.from({ length: 100 }, (_, i) => ({
        pool_id: pool.id,
        liquidity_depth: BigInt(1000000 + i * 10000),
        volume_24h: BigInt(50000 + i * 1000),
        volatility_score: 2500 + (i % 1000),
        avg_slippage: 150 + (i % 100),
        calculated_at: new Date(Date.now() - i * 60000), // 1 minute intervals
      }));

      const start = Date.now();
      const created = await PoolMetricModel.batchCreate(metrics);
      const duration = Date.now() - start;

      expect(created).toHaveLength(100);
      expect(duration).toBeLessThan(5000); // Should complete within 5 seconds

      // Test query performance
      const queryStart = Date.now();
      const history = await PoolMetricModel.getHistoryForPool(pool.id, 30);
      const queryDuration = Date.now() - queryStart;

      expect(history.length).toBeGreaterThan(0);
      expect(queryDuration).toBeLessThan(1000); // Should complete within 1 second
    });
  });
});
