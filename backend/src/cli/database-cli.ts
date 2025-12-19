#!/usr/bin/env node

import { Command } from "commander";
import dotenv from "dotenv";
import { db } from "../config/database";
import { migrationRunner } from "../migrations/migration-runner";
import { databaseSyncService } from "../services/database-sync";
import { logger } from "../utils/logger";

// Load environment variables
dotenv.config();

const program = new Command();

program
  .name("database-cli")
  .description("Database management CLI for Stellar Adaptive Liquidity Engine")
  .version("1.0.0");

// Initialize database connection
async function initializeDatabase() {
  try {
    await db.initialize();
    logger.info("Database connection established");
  } catch (error) {
    logger.error("Failed to connect to database:", error);
    process.exit(1);
  }
}

// Migration commands
const migrationCmd = program
  .command("migration")
  .description("Database migration management");

migrationCmd
  .command("run")
  .description("Run pending migrations")
  .action(async () => {
    await initializeDatabase();
    try {
      const result = await migrationRunner.runMigrations();
      console.log(`✅ Applied ${result.applied.length} migrations`);
      if (result.applied.length > 0) {
        console.log("Applied migrations:");
        result.applied.forEach((id) => console.log(`  - ${id}`));
      }
    } catch (error) {
      console.error("❌ Migration failed:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

migrationCmd
  .command("status")
  .description("Show migration status")
  .action(async () => {
    await initializeDatabase();
    try {
      const status = await migrationRunner.getMigrationStatus();
      console.log(`\n📊 Migration Status:`);
      console.log(`Total migrations: ${status.total}`);
      console.log(`Applied: ${status.applied}`);
      console.log(`Pending: ${status.pending}\n`);

      if (status.migrations.length > 0) {
        console.log("Migrations:");
        status.migrations.forEach((migration) => {
          const statusIcon = migration.status === "applied" ? "✅" : "⏳";
          const appliedAt = migration.applied_at
            ? ` (${migration.applied_at.toISOString()})`
            : "";
          console.log(`  ${statusIcon} ${migration.name}${appliedAt}`);
        });
      }
    } catch (error) {
      console.error("❌ Failed to get migration status:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

migrationCmd
  .command("create <name>")
  .description("Create a new migration file")
  .action(async (name: string) => {
    try {
      const filename = await migrationRunner.createMigration(name);
      console.log(`✅ Created migration: ${filename}`);
    } catch (error) {
      console.error("❌ Failed to create migration:", error);
      process.exit(1);
    }
  });

migrationCmd
  .command("rollback <migration-id>")
  .description("Rollback a specific migration")
  .action(async (migrationId: string) => {
    await initializeDatabase();
    try {
      await migrationRunner.rollbackMigration(migrationId);
      console.log(`✅ Rolled back migration: ${migrationId}`);
    } catch (error) {
      console.error("❌ Rollback failed:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

// Sync commands
const syncCmd = program
  .command("sync")
  .description("Database synchronization management");

syncCmd
  .command("health-scores")
  .description("Update pool health scores from latest metrics")
  .action(async () => {
    await initializeDatabase();
    try {
      const updatedCount = await databaseSyncService.syncPoolHealthScores();
      console.log(`✅ Updated health scores for ${updatedCount} pools`);
    } catch (error) {
      console.error("❌ Health score sync failed:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

syncCmd
  .command("cleanup")
  .description("Clean up old data")
  .option("-d, --days <days>", "Days of data to keep", "90")
  .action(async (options) => {
    await initializeDatabase();
    try {
      const daysToKeep = parseInt(options.days);
      const result = await databaseSyncService.cleanupOldData(daysToKeep);
      console.log(`✅ Cleanup completed:`);
      console.log(`  - Deleted ${result.metrics_deleted} old metrics`);
      console.log(`  - Updated ${result.rewards_cleaned} position scores`);
    } catch (error) {
      console.error("❌ Cleanup failed:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

// Health check command
program
  .command("health")
  .description("Check database health and connectivity")
  .action(async () => {
    await initializeDatabase();
    try {
      const health = await db.healthCheck();
      console.log(`\n🏥 Database Health Check:`);
      console.log(
        `Status: ${health.status === "healthy" ? "✅ Healthy" : "❌ Unhealthy"}`
      );
      console.log(`Latency: ${health.latency}ms`);

      // Check table counts
      const tables = ["pools", "positions", "pool_metrics", "rewards"];
      console.log("\n📊 Table Statistics:");

      for (const table of tables) {
        try {
          const result = await db.query(
            `SELECT COUNT(*) as count FROM ${table}`
          );
          const count = parseInt(result.rows[0].count);
          console.log(`  ${table}: ${count.toLocaleString()} records`);
        } catch (error) {
          console.log(`  ${table}: ❌ Error querying table`);
        }
      }

      // Check recent activity
      try {
        const recentMetrics = await db.query(`
          SELECT COUNT(*) as count 
          FROM pool_metrics 
          WHERE calculated_at >= NOW() - INTERVAL '1 hour'
        `);
        const recentCount = parseInt(recentMetrics.rows[0].count);
        console.log(`\n⏰ Recent Activity:`);
        console.log(`  Metrics in last hour: ${recentCount}`);
      } catch (error) {
        console.log(`\n⏰ Recent Activity: ❌ Error checking activity`);
      }
    } catch (error) {
      console.error("❌ Health check failed:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

// Backup command
program
  .command("backup")
  .description("Create database backup")
  .option(
    "-f, --file <file>",
    "Backup file path",
    `backup_${new Date().toISOString().split("T")[0]}.sql`
  )
  .action(async (options) => {
    try {
      const { execSync } = require("child_process");
      const config = {
        host: process.env.DB_HOST || "localhost",
        port: process.env.DB_PORT || "5432",
        database: process.env.DB_NAME || "stellar_liquidity",
        user: process.env.DB_USER || "postgres",
      };

      const command = `pg_dump -h ${config.host} -p ${config.port} -U ${config.user} -d ${config.database} -f ${options.file}`;

      console.log(`📦 Creating backup: ${options.file}`);
      execSync(command, { stdio: "inherit" });
      console.log(`✅ Backup created successfully: ${options.file}`);
    } catch (error) {
      console.error("❌ Backup failed:", error);
      process.exit(1);
    }
  });

// Restore command
program
  .command("restore <file>")
  .description("Restore database from backup")
  .option("--confirm", "Confirm restoration (will overwrite existing data)")
  .action(async (file: string, options) => {
    if (!options.confirm) {
      console.error(
        "❌ Restoration requires --confirm flag to prevent accidental data loss"
      );
      process.exit(1);
    }

    try {
      const { execSync } = require("child_process");
      const config = {
        host: process.env.DB_HOST || "localhost",
        port: process.env.DB_PORT || "5432",
        database: process.env.DB_NAME || "stellar_liquidity",
        user: process.env.DB_USER || "postgres",
      };

      const command = `psql -h ${config.host} -p ${config.port} -U ${config.user} -d ${config.database} -f ${file}`;

      console.log(`📥 Restoring from backup: ${file}`);
      execSync(command, { stdio: "inherit" });
      console.log(`✅ Restoration completed successfully`);
    } catch (error) {
      console.error("❌ Restoration failed:", error);
      process.exit(1);
    }
  });

// Performance analysis command
program
  .command("analyze")
  .description("Analyze database performance and suggest optimizations")
  .action(async () => {
    await initializeDatabase();
    try {
      console.log(`\n🔍 Database Performance Analysis:`);

      // Check index usage
      const indexUsage = await db.query(`
        SELECT 
          schemaname,
          tablename,
          indexname,
          idx_tup_read,
          idx_tup_fetch
        FROM pg_stat_user_indexes 
        WHERE idx_tup_read > 0
        ORDER BY idx_tup_read DESC
        LIMIT 10
      `);

      console.log(`\n📈 Top Index Usage:`);
      indexUsage.rows.forEach((row) => {
        console.log(
          `  ${row.tablename}.${
            row.indexname
          }: ${row.idx_tup_read.toLocaleString()} reads`
        );
      });

      // Check table sizes
      const tableSizes = await db.query(`
        SELECT 
          tablename,
          pg_size_pretty(pg_total_relation_size(tablename::regclass)) as size
        FROM pg_tables 
        WHERE schemaname = 'public'
        ORDER BY pg_total_relation_size(tablename::regclass) DESC
      `);

      console.log(`\n💾 Table Sizes:`);
      tableSizes.rows.forEach((row) => {
        console.log(`  ${row.tablename}: ${row.size}`);
      });

      // Check slow queries (if pg_stat_statements is available)
      try {
        const slowQueries = await db.query(`
          SELECT 
            query,
            calls,
            total_time,
            mean_time
          FROM pg_stat_statements 
          ORDER BY mean_time DESC 
          LIMIT 5
        `);

        if (slowQueries.rows.length > 0) {
          console.log(`\n🐌 Slowest Queries:`);
          slowQueries.rows.forEach((row, i) => {
            console.log(
              `  ${i + 1}. Mean time: ${row.mean_time.toFixed(2)}ms, Calls: ${
                row.calls
              }`
            );
            console.log(`     ${row.query.substring(0, 100)}...`);
          });
        }
      } catch (error) {
        console.log(
          `\n🐌 Slow query analysis: pg_stat_statements not available`
        );
      }
    } catch (error) {
      console.error("❌ Performance analysis failed:", error);
      process.exit(1);
    } finally {
      await db.close();
    }
  });

// Error handling
program.on("command:*", () => {
  console.error(
    "❌ Invalid command: %s\nSee --help for a list of available commands.",
    program.args.join(" ")
  );
  process.exit(1);
});

if (process.argv.length === 2) {
  program.help();
}

program.parse(process.argv);
