const { Client } = require("pg");

async function resetFailedMigration() {
  const client = new Client({
    connectionString:
      process.env.DATABASE_URL ||
      "postgresql://stellar_user:stellar_password@localhost:5432/stellar_liquidity",
  });

  try {
    await client.connect();
    console.log("Connected to database");

    // Remove the failed migration from the migrations table
    const result = await client.query(
      "DELETE FROM migrations WHERE id = '002_performance_optimizations'"
    );

    console.log(`Removed ${result.rowCount} migration record(s)`);

    // Check current migration status
    const status = await client.query(
      "SELECT id, name, applied_at FROM migrations ORDER BY applied_at"
    );
    console.log("Current migrations:");
    status.rows.forEach((row) => {
      console.log(`  - ${row.id}: ${row.name} (${row.applied_at})`);
    });
  } catch (error) {
    console.error("Error:", error.message);
  } finally {
    await client.end();
  }
}

resetFailedMigration();
