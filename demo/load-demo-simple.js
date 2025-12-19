const { Client } = require("pg");

async function loadSimpleDemoData() {
  console.log("🔄 Loading Demo Data into Database...\n");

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
      "DELETE FROM rewards WHERE user_address LIKE '%CONSERVATIVE%' OR user_address LIKE '%MERCENARY%'"
    );
    await client.query(
      "DELETE FROM pool_metrics WHERE pool_id IN (SELECT id FROM pools WHERE stellar_pool_id LIKE '%demo%')"
    );
    await client.query(
      "DELETE FROM positions WHERE user_address LIKE '%CONSERVATIVE%' OR user_address LIKE '%MERCENARY%'"
    );
    await client.query("DELETE FROM pools WHERE stellar_pool_id LIKE '%demo%'");

    // Insert demo pools
    console.log("🏊 Inserting demo pools...");

    const usdcXlmResult = await client.query(
      `
      INSERT INTO pools (stellar_pool_id, asset_a, asset_b, base_rate, corridor_weight, total_liquidity, health_score, active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, stellar_pool_id
    `,
      [
        "demo_pool_usdc_xlm_001",
        "USDC:GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
        "native",
        500,
        9,
        "1500000",
        8500,
        true,
      ]
    );

    const eurcXlmResult = await client.query(
      `
      INSERT INTO pools (stellar_pool_id, asset_a, asset_b, base_rate, corridor_weight, total_liquidity, health_score, active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, stellar_pool_id
    `,
      [
        "demo_pool_eurc_xlm_001",
        "EURC:GA6HCMBLTZS5VYYBCATRBRZ3BZJMAFUDKYYF6AH6MVCMGWMRDNSWJPIH",
        "native",
        450,
        8,
        "800000",
        7800,
        true,
      ]
    );

    const aquaXlmResult = await client.query(
      `
      INSERT INTO pools (stellar_pool_id, asset_a, asset_b, base_rate, corridor_weight, total_liquidity, health_score, active)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING id, stellar_pool_id
    `,
      [
        "demo_pool_aqua_xlm_001",
        "AQUA:GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
        "native",
        800,
        3,
        "300000",
        6200,
        true,
      ]
    );

    console.log("   ✅ Inserted 3 pools");

    // Insert demo positions
    console.log("📍 Inserting demo positions...");

    const conservativeUser =
      "GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123";
    const mercenaryUser = "GMERCENARY1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234";

    await client.query(
      `
      INSERT INTO positions (user_address, pool_id, amount, entry_time, last_claim, accumulated_rewards, time_weighted_score)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
      [
        conservativeUser,
        usdcXlmResult.rows[0].id,
        "50000",
        new Date(Date.now() - 90 * 24 * 60 * 60 * 1000),
        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        "1250",
        "8500",
      ]
    );

    await client.query(
      `
      INSERT INTO positions (user_address, pool_id, amount, entry_time, last_claim, accumulated_rewards, time_weighted_score)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
      [
        conservativeUser,
        eurcXlmResult.rows[0].id,
        "30000",
        new Date(Date.now() - 60 * 24 * 60 * 60 * 1000),
        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        "285",
        "7200",
      ]
    );

    // Mercenary position (amount 0 = withdrawn)
    await client.query(
      `
      INSERT INTO positions (user_address, pool_id, amount, entry_time, last_claim, accumulated_rewards, time_weighted_score)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
    `,
      [
        mercenaryUser,
        aquaXlmResult.rows[0].id,
        "0",
        new Date(Date.now() - 14 * 24 * 60 * 60 * 1000),
        null,
        "0",
        "1200",
      ]
    );

    console.log("   ✅ Inserted 3 positions");

    // Insert demo rewards
    console.log("🎁 Inserting demo rewards...");

    await client.query(
      `
      INSERT INTO rewards (user_address, pool_id, amount, asset_code, earned_at, claimed)
      VALUES ($1, $2, $3, $4, $5, $6)
    `,
      [
        conservativeUser,
        usdcXlmResult.rows[0].id,
        "1250",
        "USDC",
        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        false,
      ]
    );

    await client.query(
      `
      INSERT INTO rewards (user_address, pool_id, amount, asset_code, earned_at, claimed)
      VALUES ($1, $2, $3, $4, $5, $6)
    `,
      [
        conservativeUser,
        eurcXlmResult.rows[0].id,
        "285",
        "EURC",
        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
        false,
      ]
    );

    console.log("   ✅ Inserted 2 rewards");

    // Insert pool metrics
    console.log("📊 Inserting pool metrics...");

    const pools = [
      usdcXlmResult.rows[0],
      eurcXlmResult.rows[0],
      aquaXlmResult.rows[0],
    ];
    let metricsCount = 0;

    for (const pool of pools) {
      for (let i = 0; i < 7; i++) {
        const date = new Date(Date.now() - i * 24 * 60 * 60 * 1000);
        const baseLiquidity = pool.stellar_pool_id.includes("usdc")
          ? 1500000
          : pool.stellar_pool_id.includes("eurc")
          ? 800000
          : 300000;

        await client.query(
          `
          INSERT INTO pool_metrics (pool_id, liquidity_depth, volume_24h, volatility_score, avg_slippage, calculated_at)
          VALUES ($1, $2, $3, $4, $5, $6)
        `,
          [
            pool.id,
            baseLiquidity.toString(),
            Math.floor(
              baseLiquidity * 0.1 * (0.8 + Math.random() * 0.4)
            ).toString(),
            Math.floor(1000 + Math.random() * 2000),
            Math.floor(25 + Math.random() * 50),
            date,
          ]
        );
        metricsCount++;
      }
    }

    console.log(`   ✅ Inserted ${metricsCount} pool metrics`);

    console.log("\n✅ Demo data loaded successfully!");

    // Show summary
    const poolCount = await client.query(
      "SELECT COUNT(*) FROM pools WHERE stellar_pool_id LIKE '%demo%'"
    );
    const positionCount = await client.query(
      "SELECT COUNT(*) FROM positions WHERE user_address LIKE '%CONSERVATIVE%' OR user_address LIKE '%MERCENARY%'"
    );
    const rewardCount = await client.query(
      "SELECT COUNT(*) FROM rewards WHERE user_address LIKE '%CONSERVATIVE%' OR user_address LIKE '%MERCENARY%'"
    );

    console.log("\n📊 Data Summary:");
    console.log(`   Pools: ${poolCount.rows[0].count}`);
    console.log(`   Positions: ${positionCount.rows[0].count}`);
    console.log(`   Rewards: ${rewardCount.rows[0].count}`);
    console.log(`   Metrics: ${metricsCount}`);

    console.log("\n🧪 Test API Endpoints:");
    console.log("   curl http://localhost:3001/api/v1/pools");
    console.log(
      '   curl "http://localhost:3001/api/v1/positions/GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123"'
    );
    console.log(
      '   curl "http://localhost:3001/api/v1/rewards/GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123/claimable"'
    );

    console.log("\n🎭 Demo Scenarios:");
    console.log(
      "   Conservative Provider: GCONSERVATIVE1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ123"
    );
    console.log(
      "   Mercenary Capital: GMERCENARY1234567890ABCDEFGHIJKLMNOPQRSTUVWXYZ1234"
    );
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  loadSimpleDemoData();
}

module.exports = { loadSimpleDemoData };
