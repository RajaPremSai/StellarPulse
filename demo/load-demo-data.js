const { Client } = require("pg");
const fs = require("fs");
const path = require("path");

async function loadDemoData() {
  console.log("🔄 Loading Demo Data into Database...\n");

  // Read the generated demo data
  const demoDataPath = path.join(__dirname, "output", "demo-data.json");

  if (!fs.existsSync(demoDataPath)) {
    console.error(
      "❌ Demo data file not found. Please run: node generate-demo-data.js"
    );
    process.exit(1);
  }

  const demoData = JSON.parse(fs.readFileSync(demoDataPath, "utf8"));

  // Connect to database
  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ||
      "postgresql://stellar_user:stellar_password@localhost:5432/stellar_liquidity",
  });

  try {
    await client.connect();
    console.log("✅ Connected to database");

    // Clear existing demo data
    console.log("🧹 Clearing existing demo data...");
    await client.query(
      "DELETE FROM rewards WHERE user_address LIKE 'G%CONSERVATIVE%' OR user_address LIKE 'G%MERCENARY%'"
    );
    await client.query("DELETE FROM pool_metrics WHERE pool_id LIKE '%-001'");
    await client.query(
      "DELETE FROM positions WHERE user_address LIKE 'G%CONSERVATIVE%' OR user_address LIKE 'G%MERCENARY%'"
    );
    await client.query("DELETE FROM pools WHERE id LIKE '%-001'");

    // Insert pools
    console.log("🏊 Inserting pools...");
    for (const pool of demoData.pools) {
      await client.query(
        `
        INSERT INTO pools (id, stellar_pool_id, asset_a, asset_b, base_rate, corridor_weight, total_liquidity, health_score, active, created_at, updated_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          total_liquidity = EXCLUDED.total_liquidity,
          health_score = EXCLUDED.health_score,
          updated_at = EXCLUDED.updated_at
      `,
        [
          pool.id,
          pool.stellar_pool_id,
          pool.asset_a,
          pool.asset_b,
          pool.base_rate,
          pool.corridor_weight,
          pool.total_liquidity,
          pool.health_score,
          pool.active,
          pool.created_at,
          pool.updated_at,
        ]
      );
    }
    console.log(`   ✅ Inserted ${demoData.pools.length} pools`);

    // Insert positions
    console.log("📍 Inserting positions...");
    for (const position of demoData.positions) {
      await client.query(
        `
        INSERT INTO positions (id, user_address, pool_id, amount, entry_time, last_claim, accumulated_rewards, time_weighted_score, status)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        ON CONFLICT (id) DO UPDATE SET
          amount = EXCLUDED.amount,
          accumulated_rewards = EXCLUDED.accumulated_rewards,
          time_weighted_score = EXCLUDED.time_weighted_score,
          status = EXCLUDED.status
      `,
        [
          position.id,
          position.user_address,
          position.pool_id,
          position.amount,
          position.entry_time,
          position.last_claim,
          position.accumulated_rewards,
          position.time_weighted_score,
          position.status,
        ]
      );
    }
    console.log(`   ✅ Inserted ${demoData.positions.length} positions`);

    // Insert rewards
    console.log("🎁 Inserting rewards...");
    for (const reward of demoData.rewards) {
      await client.query(
        `
        INSERT INTO rewards (id, user_address, pool_id, amount, asset_code, asset_issuer, earned_at, claimed_at, claimed, reward_type)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
        ON CONFLICT (id) DO UPDATE SET
          amount = EXCLUDED.amount,
          claimed = EXCLUDED.claimed,
          claimed_at = EXCLUDED.claimed_at
      `,
        [
          reward.id,
          reward.user_address,
          reward.pool_id,
          reward.amount,
          reward.asset_code,
          reward.asset_issuer,
          reward.earned_at,
          reward.claimed_at,
          reward.claimed,
          reward.reward_type,
        ]
      );
    }
    console.log(`   ✅ Inserted ${demoData.rewards.length} rewards`);

    // Insert pool metrics
    console.log("📊 Inserting pool metrics...");
    let metricsInserted = 0;
    for (const metric of demoData.pool_metrics) {
      await client.query(
        `
        INSERT INTO pool_metrics (pool_id, liquidity_depth, volume_24h, volatility_score, avg_slippage, calculated_at)
        VALUES ($1, $2, $3, $4, $5, $6)
        ON CONFLICT DO NOTHING
      `,
        [
          metric.pool_id,
          metric.liquidity_depth,
          metric.volume_24h,
          metric.volatility_score,
          metric.avg_slippage,
          metric.calculated_at,
        ]
      );
      metricsInserted++;
    }
    console.log(`   ✅ Inserted ${metricsInserted} pool metrics`);

    // Verify data
    console.log("\n🔍 Verifying loaded data...");

    const poolCount = await client.query(
      "SELECT COUNT(*) FROM pools WHERE id LIKE '%-001'"
    );
    const positionCount = await client.query(
      "SELECT COUNT(*) FROM positions WHERE user_address LIKE 'G%CONSERVATIVE%' OR user_address LIKE 'G%MERCENARY%'"
    );
    const rewardCount = await client.query(
      "SELECT COUNT(*) FROM rewards WHERE user_address LIKE 'G%CONSERVATIVE%' OR user_address LIKE 'G%MERCENARY%'"
    );
    const metricsCount = await client.query(
      "SELECT COUNT(*) FROM pool_metrics WHERE pool_id LIKE '%-001'"
    );

    console.log(`   📊 Pools: ${poolCount.rows[0].count}`);
    console.log(`   📍 Positions: ${positionCount.rows[0].count}`);
    console.log(`   🎁 Rewards: ${rewardCount.rows[0].count}`);
    console.log(`   📈 Metrics: ${metricsCount.rows[0].count}`);

    console.log("\n✅ Demo data loaded successfully!");

    console.log("\n🧪 Test API Endpoints:");
    console.log("   curl http://localhost:3001/api/v1/pools");
    console.log(
      "   curl http://localhost:3001/api/v1/positions/GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123"
    );
    console.log(
      "   curl http://localhost:3001/api/v1/rewards/GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123/claimable"
    );
    console.log("   curl http://localhost:3001/api/v1/pools/USDC-XLM-001");

    console.log("\n🎭 Demo Scenarios Available:");
    console.log(
      "   - Conservative Provider: GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123"
    );
    console.log(
      "   - Mercenary Capital: GMERCENARY1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234"
    );
    console.log("   - Pools: USDC-XLM-001, EURC-XLM-001, AQUA-XLM-001");
  } catch (error) {
    console.error("❌ Error loading demo data:", error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

// Run if called directly
if (require.main === module) {
  loadDemoData();
}

module.exports = { loadDemoData };
