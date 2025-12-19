import { readdir, readFile } from "fs/promises";
import { join } from "path";
import { db } from "../config/database";
import { logger } from "../utils/logger";

export interface Migration {
  id: string;
  name: string;
  up: string;
  down: string;
  applied_at?: Date;
}

export class MigrationRunner {
  private migrationsPath: string;

  constructor(migrationsPath: string = join(__dirname, "sql")) {
    this.migrationsPath = migrationsPath;
  }

  async initialize(): Promise<void> {
    // Create migrations table if it doesn't exist
    const createMigrationsTable = `
      CREATE TABLE IF NOT EXISTS migrations (
        id VARCHAR(255) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        applied_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      );
    `;

    try {
      await db.query(createMigrationsTable);
      logger.info("Migrations table initialized");
    } catch (error) {
      logger.error("Failed to initialize migrations table:", error);
      throw error;
    }
  }

  async loadMigrations(): Promise<Migration[]> {
    try {
      const files = await readdir(this.migrationsPath);
      const migrationFiles = files
        .filter((file) => file.endsWith(".sql"))
        .sort(); // Ensure migrations run in order

      const migrations: Migration[] = [];

      for (const file of migrationFiles) {
        const filePath = join(this.migrationsPath, file);
        const content = await readFile(filePath, "utf-8");

        // Parse migration file (expecting -- UP and -- DOWN sections)
        const upMatch = content.match(/-- UP\s*\n([\s\S]*?)(?=-- DOWN|$)/i);
        const downMatch = content.match(/-- DOWN\s*\n([\s\S]*?)$/i);

        if (!upMatch) {
          logger.warn(`Migration ${file} missing UP section, skipping`);
          continue;
        }

        const migration: Migration = {
          id: file.replace(".sql", ""),
          name: file,
          up: upMatch[1].trim(),
          down: downMatch ? downMatch[1].trim() : "",
        };

        migrations.push(migration);
      }

      return migrations;
    } catch (error) {
      logger.error("Failed to load migrations:", error);
      throw error;
    }
  }

  async getAppliedMigrations(): Promise<string[]> {
    try {
      const result = await db.query(
        "SELECT id FROM migrations ORDER BY applied_at ASC"
      );
      return result.rows.map((row: any) => row.id);
    } catch (error) {
      logger.error("Failed to get applied migrations:", error);
      throw error;
    }
  }

  async runMigrations(): Promise<{ applied: string[]; skipped: string[] }> {
    await this.initialize();

    const allMigrations = await this.loadMigrations();
    const appliedMigrations = await this.getAppliedMigrations();

    const pendingMigrations = allMigrations.filter(
      (migration) => !appliedMigrations.includes(migration.id)
    );

    const applied: string[] = [];
    const skipped: string[] = [];

    if (pendingMigrations.length === 0) {
      logger.info("No pending migrations to run");
      return { applied, skipped };
    }

    logger.info(`Running ${pendingMigrations.length} pending migrations`);

    for (const migration of pendingMigrations) {
      try {
        await db.transaction(async (client) => {
          // Run the migration
          await client.query(migration.up);

          // Record that it was applied
          await client.query(
            "INSERT INTO migrations (id, name) VALUES ($1, $2)",
            [migration.id, migration.name]
          );
        });

        applied.push(migration.id);
        logger.info(`Applied migration: ${migration.name}`);
      } catch (error) {
        logger.error(`Failed to apply migration ${migration.name}:`, error);
        throw error;
      }
    }

    logger.info(`Successfully applied ${applied.length} migrations`);
    return { applied, skipped };
  }

  async rollbackMigration(migrationId: string): Promise<void> {
    const allMigrations = await this.loadMigrations();
    const migration = allMigrations.find((m) => m.id === migrationId);

    if (!migration) {
      throw new Error(`Migration ${migrationId} not found`);
    }

    if (!migration.down) {
      throw new Error(`Migration ${migrationId} has no DOWN section`);
    }

    // Check if migration is applied
    const appliedMigrations = await this.getAppliedMigrations();
    if (!appliedMigrations.includes(migrationId)) {
      throw new Error(`Migration ${migrationId} is not applied`);
    }

    try {
      await db.transaction(async (client) => {
        // Run the rollback
        await client.query(migration.down);

        // Remove from migrations table
        await client.query("DELETE FROM migrations WHERE id = $1", [
          migrationId,
        ]);
      });

      logger.info(`Rolled back migration: ${migration.name}`);
    } catch (error) {
      logger.error(`Failed to rollback migration ${migration.name}:`, error);
      throw error;
    }
  }

  async getMigrationStatus(): Promise<{
    total: number;
    applied: number;
    pending: number;
    migrations: Array<{
      id: string;
      name: string;
      status: "applied" | "pending";
      applied_at?: Date;
    }>;
  }> {
    const allMigrations = await this.loadMigrations();
    const appliedResult = await db.query(
      "SELECT id, applied_at FROM migrations ORDER BY applied_at ASC"
    );

    const appliedMap = new Map(
      appliedResult.rows.map((row: any) => [row.id, new Date(row.applied_at)])
    );

    const migrations = allMigrations.map((migration) => ({
      id: migration.id,
      name: migration.name,
      status: appliedMap.has(migration.id)
        ? ("applied" as const)
        : ("pending" as const),
      applied_at: appliedMap.get(migration.id) || undefined,
    }));

    return {
      total: allMigrations.length,
      applied: appliedMap.size,
      pending: allMigrations.length - appliedMap.size,
      migrations,
    };
  }

  async createMigration(name: string): Promise<string> {
    const timestamp = new Date()
      .toISOString()
      .replace(/[-:]/g, "")
      .split(".")[0];
    const filename = `${timestamp}_${name
      .replace(/\s+/g, "_")
      .toLowerCase()}.sql`;

    const template = `-- Migration: ${name}
-- Created: ${new Date().toISOString()}

-- UP
-- Add your migration SQL here


-- DOWN
-- Add your rollback SQL here

`;

    const filePath = join(this.migrationsPath, filename);

    try {
      const { writeFile } = await import("fs/promises");
      await writeFile(filePath, template);
      logger.info(`Created migration file: ${filename}`);
      return filename;
    } catch (error) {
      logger.error("Failed to create migration file:", error);
      throw error;
    }
  }
}

export const migrationRunner = new MigrationRunner();
