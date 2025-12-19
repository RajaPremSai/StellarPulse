import { PoolClient } from "pg";
import { db } from "../config/database";
import { logger } from "../utils/logger";
import {
  Pool,
  CreatePoolData,
  UpdatePoolData,
  PoolFilters,
  PoolWithMetrics,
  PoolAnalytics,
} from "./types";

export class PoolModel {
  static async create(
    data: CreatePoolData,
    client?: PoolClient
  ): Promise<Pool> {
    const query = `
      INSERT INTO pools (
        stellar_pool_id, asset_a, asset_b, base_rate, corridor_weight,
        total_liquidity, health_score, active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `;

    const values = [
      data.stellar_pool_id,
      data.asset_a,
      data.asset_b,
      data.base_rate.toString(),
      data.corridor_weight,
      (data.total_liquidity || 0n).toString(),
      data.health_score || 5000,
      data.active !== false,
    ];

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      const pool = this.mapRowToPool(result.rows[0]);
      logger.info("Pool created successfully", {
        pool_id: pool.id,
        stellar_pool_id: pool.stellar_pool_id,
      });
      return pool;
    } catch (error) {
      logger.error("Failed to create pool:", error);
      throw error;
    }
  }

  static async findById(id: string): Promise<Pool | null> {
    const query = "SELECT * FROM pools WHERE id = $1";

    try {
      const result = await db.query(query, [id]);
      return result.rows.length > 0 ? this.mapRowToPool(result.rows[0]) : null;
    } catch (error) {
      logger.error("Failed to find pool by ID:", error);
      throw error;
    }
  }

  static async findByStellarId(stellarPoolId: string): Promise<Pool | null> {
    const query = "SELECT * FROM pools WHERE stellar_pool_id = $1";

    try {
      const result = await db.query(query, [stellarPoolId]);
      return result.rows.length > 0 ? this.mapRowToPool(result.rows[0]) : null;
    } catch (error) {
      logger.error("Failed to find pool by Stellar ID:", error);
      throw error;
    }
  }

  static async findMany(filters: PoolFilters = {}): Promise<Pool[]> {
    let query = "SELECT * FROM pools WHERE 1=1";
    const values: any[] = [];
    let paramCount = 0;

    // Apply filters
    if (filters.active !== undefined) {
      query += ` AND active = $${++paramCount}`;
      values.push(filters.active);
    }

    if (filters.asset_a) {
      query += ` AND asset_a = $${++paramCount}`;
      values.push(filters.asset_a);
    }

    if (filters.asset_b) {
      query += ` AND asset_b = $${++paramCount}`;
      values.push(filters.asset_b);
    }

    if (filters.min_health_score !== undefined) {
      query += ` AND health_score >= $${++paramCount}`;
      values.push(filters.min_health_score);
    }

    if (filters.max_health_score !== undefined) {
      query += ` AND health_score <= $${++paramCount}`;
      values.push(filters.max_health_score);
    }

    // Apply ordering
    const orderBy = filters.order_by || "created_at";
    const orderDirection = filters.order_direction || "DESC";
    query += ` ORDER BY ${orderBy} ${orderDirection}`;

    // Apply pagination
    if (filters.limit) {
      query += ` LIMIT $${++paramCount}`;
      values.push(filters.limit);
    }

    if (filters.offset) {
      query += ` OFFSET $${++paramCount}`;
      values.push(filters.offset);
    }

    try {
      const result = await db.query(query, values);
      return result.rows.map(this.mapRowToPool);
    } catch (error) {
      logger.error("Failed to find pools:", error);
      throw error;
    }
  }

  static async update(
    id: string,
    data: UpdatePoolData,
    client?: PoolClient
  ): Promise<Pool | null> {
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 0;

    if (data.base_rate !== undefined) {
      updates.push(`base_rate = $${++paramCount}`);
      values.push(data.base_rate.toString());
    }

    if (data.corridor_weight !== undefined) {
      updates.push(`corridor_weight = $${++paramCount}`);
      values.push(data.corridor_weight);
    }

    if (data.total_liquidity !== undefined) {
      updates.push(`total_liquidity = $${++paramCount}`);
      values.push(data.total_liquidity.toString());
    }

    if (data.health_score !== undefined) {
      updates.push(`health_score = $${++paramCount}`);
      values.push(data.health_score);
    }

    if (data.active !== undefined) {
      updates.push(`active = $${++paramCount}`);
      values.push(data.active);
    }

    if (updates.length === 0) {
      throw new Error("No fields to update");
    }

    const query = `
      UPDATE pools 
      SET ${updates.join(", ")}, updated_at = NOW()
      WHERE id = $${++paramCount}
      RETURNING *
    `;
    values.push(id);

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      if (result.rows.length === 0) {
        return null;
      }

      const pool = this.mapRowToPool(result.rows[0]);
      logger.info("Pool updated successfully", { pool_id: pool.id });
      return pool;
    } catch (error) {
      logger.error("Failed to update pool:", error);
      throw error;
    }
  }

  static async delete(id: string, client?: PoolClient): Promise<boolean> {
    const query = "DELETE FROM pools WHERE id = $1";

    try {
      const result = client
        ? await client.query(query, [id])
        : await db.query(query, [id]);

      const deleted = result.rowCount > 0;
      if (deleted) {
        logger.info("Pool deleted successfully", { pool_id: id });
      }
      return deleted;
    } catch (error) {
      logger.error("Failed to delete pool:", error);
      throw error;
    }
  }

  static async findWithMetrics(
    filters: PoolFilters = {}
  ): Promise<PoolWithMetrics[]> {
    let query = `
      SELECT 
        p.*,
        pm.liquidity_depth,
        pm.volume_24h,
        pm.volatility_score,
        pm.avg_slippage,
        pm.calculated_at as metrics_calculated_at,
        COUNT(pos.id) as total_positions,
        COALESCE(SUM(r.amount), 0) as total_rewards
      FROM pools p
      LEFT JOIN LATERAL (
        SELECT * FROM pool_metrics 
        WHERE pool_id = p.id 
        ORDER BY calculated_at DESC 
        LIMIT 1
      ) pm ON true
      LEFT JOIN positions pos ON pos.pool_id = p.id
      LEFT JOIN rewards r ON r.pool_id = p.id AND r.claimed = true
      WHERE p.active = true
    `;

    const values: any[] = [];
    let paramCount = 0;

    // Apply additional filters
    if (filters.asset_a) {
      query += ` AND p.asset_a = $${++paramCount}`;
      values.push(filters.asset_a);
    }

    if (filters.asset_b) {
      query += ` AND p.asset_b = $${++paramCount}`;
      values.push(filters.asset_b);
    }

    query += ` GROUP BY p.id, pm.liquidity_depth, pm.volume_24h, pm.volatility_score, pm.avg_slippage, pm.calculated_at`;

    // Apply ordering
    const orderBy = filters.order_by || "p.health_score";
    const orderDirection = filters.order_direction || "DESC";
    query += ` ORDER BY ${orderBy} ${orderDirection}`;

    // Apply pagination
    if (filters.limit) {
      query += ` LIMIT $${++paramCount}`;
      values.push(filters.limit);
    }

    if (filters.offset) {
      query += ` OFFSET $${++paramCount}`;
      values.push(filters.offset);
    }

    try {
      const result = await db.query(query, values);
      return result.rows.map((row) => {
        const pool = this.mapRowToPool(row);
        const poolWithMetrics: PoolWithMetrics = {
          ...pool,
          total_positions: parseInt(row.total_positions) || 0,
          total_rewards: BigInt(row.total_rewards || "0"),
        };

        if (row.liquidity_depth) {
          poolWithMetrics.latest_metrics = {
            id: "", // Not needed for this query
            pool_id: pool.id,
            liquidity_depth: BigInt(row.liquidity_depth),
            volume_24h: BigInt(row.volume_24h),
            volatility_score: row.volatility_score,
            avg_slippage: row.avg_slippage,
            calculated_at: new Date(row.metrics_calculated_at),
            created_at: new Date(row.metrics_calculated_at),
          };
        }

        return poolWithMetrics;
      });
    } catch (error) {
      logger.error("Failed to find pools with metrics:", error);
      throw error;
    }
  }

  static async getAnalytics(poolId: string): Promise<PoolAnalytics | null> {
    const query = `
      SELECT 
        p.*,
        COUNT(DISTINCT pos.id) as total_providers,
        COALESCE(SUM(r.amount), 0) as total_rewards_distributed,
        AVG(pm_week.health_score) as avg_health_score_7d
      FROM pools p
      LEFT JOIN positions pos ON pos.pool_id = p.id
      LEFT JOIN rewards r ON r.pool_id = p.id AND r.claimed = true
      LEFT JOIN (
        SELECT pool_id, health_score 
        FROM pool_metrics 
        WHERE pool_id = $1 AND calculated_at >= NOW() - INTERVAL '7 days'
      ) pm_week ON pm_week.pool_id = p.id
      WHERE p.id = $1
      GROUP BY p.id
    `;

    try {
      const result = await db.query(query, [poolId]);
      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      const pool = this.mapRowToPool(row);

      // Get metrics history for the last 30 days
      const metricsQuery = `
        SELECT * FROM pool_metrics 
        WHERE pool_id = $1 AND calculated_at >= NOW() - INTERVAL '30 days'
        ORDER BY calculated_at DESC
      `;
      const metricsResult = await db.query(metricsQuery, [poolId]);

      // Simple APY estimation (this would be more complex in production)
      const estimatedApy = pool.health_score * pool.corridor_weight * 0.01; // Simplified calculation

      return {
        pool_id: pool.id,
        stellar_pool_id: pool.stellar_pool_id,
        asset_pair: `${pool.asset_a}/${pool.asset_b}`,
        current_health_score: pool.health_score,
        avg_health_score_7d:
          parseFloat(row.avg_health_score_7d) || pool.health_score,
        total_liquidity: pool.total_liquidity,
        total_providers: parseInt(row.total_providers) || 0,
        total_rewards_distributed: BigInt(row.total_rewards_distributed || "0"),
        apy_estimate: estimatedApy,
        metrics_history: metricsResult.rows.map((metricRow) => ({
          id: metricRow.id,
          pool_id: metricRow.pool_id,
          liquidity_depth: BigInt(metricRow.liquidity_depth),
          volume_24h: BigInt(metricRow.volume_24h),
          volatility_score: metricRow.volatility_score,
          avg_slippage: metricRow.avg_slippage,
          calculated_at: new Date(metricRow.calculated_at),
          created_at: new Date(metricRow.created_at),
        })),
      };
    } catch (error) {
      logger.error("Failed to get pool analytics:", error);
      throw error;
    }
  }

  private static mapRowToPool(row: any): Pool {
    return {
      id: row.id,
      stellar_pool_id: row.stellar_pool_id,
      asset_a: row.asset_a,
      asset_b: row.asset_b,
      base_rate: BigInt(row.base_rate),
      corridor_weight: row.corridor_weight,
      total_liquidity: BigInt(row.total_liquidity),
      health_score: row.health_score,
      active: row.active,
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }
}
