const { Client } = require("pg");

async function createProperAddresses() {
  console.log("🔧 Creating proper 56-character Stellar addresses...\n");

  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ||
      "postgresql://stellar_user:stellar_password@localhost:5432/stellar_liquidity",
  });

  try {
    await client.connect();
    console.log("✅ Connected to database");

    // Proper 56-character Stellar addresses
    const conservativeUser =
      "GCONSERVATIVE123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ123456"; // 56 chars
    const mercenaryUser =
      "GMERCENARY123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ1234567890"; // 56 chars

    console.log("🔄 Updating to proper 56-character addresses...");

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

    console.log("\n📋 Proper Stellar addresses:");
    console.log(
      `   Conservative: ${conservativeUser} (${conservativeUser.length} chars)`
    );
    console.log(
      `   Mercenary: ${mercenaryUser} (${mercenaryUser.length} chars)`
    );

    console.log("\n🧪 Test API endpoints:");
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
  createProperAddresses();
}

module.exports = { createProperAddresses };
