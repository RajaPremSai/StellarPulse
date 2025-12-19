const { Client } = require("pg");

async function fixAddresses() {
  console.log("🔧 Fixing Stellar addresses to proper format...\n");

  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ||
      "postgresql://stellar_user:stellar_password@localhost:5432/stellar_liquidity",
  });

  try {
    await client.connect();
    console.log("✅ Connected to database");

    // Valid Stellar addresses (56 characters, starting with G)
    const conservativeUser =
      "GCONSERVATIVE123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ12345";
    const mercenaryUser =
      "GMERCENARY123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ123456789";

    console.log("🔄 Updating addresses...");

    // Update positions
    await client.query(
      `
      UPDATE positions 
      SET user_address = $1 
      WHERE user_address LIKE '%CONSERVATIVE%'
    `,
      [conservativeUser]
    );

    await client.query(
      `
      UPDATE positions 
      SET user_address = $1 
      WHERE user_address LIKE '%MERCENARY%'
    `,
      [mercenaryUser]
    );

    // Update rewards
    await client.query(
      `
      UPDATE rewards 
      SET user_address = $1 
      WHERE user_address LIKE '%CONSERVATIVE%'
    `,
      [conservativeUser]
    );

    await client.query(
      `
      UPDATE rewards 
      SET user_address = $1 
      WHERE user_address LIKE '%MERCENARY%'
    `,
      [mercenaryUser]
    );

    console.log("✅ Addresses updated successfully!");

    // Verify
    const positions = await client.query(
      "SELECT user_address FROM positions LIMIT 3"
    );
    const rewards = await client.query(
      "SELECT user_address FROM rewards LIMIT 3"
    );

    console.log("\n📋 Updated addresses:");
    console.log(
      `   Conservative: ${conservativeUser} (${conservativeUser.length} chars)`
    );
    console.log(
      `   Mercenary: ${mercenaryUser} (${mercenaryUser.length} chars)`
    );

    console.log("\n🧪 Test with corrected addresses:");
    console.log(
      `   curl "http://localhost:3001/api/v1/positions/${conservativeUser}"`
    );
    console.log(
      `   curl "http://localhost:3001/api/v1/rewards/${conservativeUser}/claimable"`
    );
  } catch (error) {
    console.error("❌ Error:", error.message);
    process.exit(1);
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  fixAddresses();
}

module.exports = { fixAddresses };
