import { PoolClient } from "pg";
import { db } from "../config/database";
import { logger } from "../utils/logger";
import { PoolMetric, CreatePoolMetricData, MetricFilters } from "./types";

export class PoolMetricModel {
  static async create(
    data: CreatePoolMetricData,
    client?: PoolClient
  ): Promise<PoolMetric> {
    const query = `
      INSERT INTO pool_metrics (
        pool_id, liquidity_depth, volume_24h, volatility_score, 
        avg_slippage, calculated_at
      ) VALUES ($1, $2, $3, $4, $5, $6)
      RETURNING *
    `;

    const values = [
      data.pool_id,
      data.liquidity_depth.toString(),
      data.volume_24h.toString(),
      data.volatility_score,
      data.avg_slippage,
      data.calculated_at,
    ];

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      const metric = this.mapRowToMetric(result.rows[0]);
      logger.info("Pool metric created successfully", {
        metric_id: metric.id,
        pool_id: metric.pool_id,
      });
      return metric;
    } catch (error) {
      logger.error("Failed to create pool metric:", error);
      throw error;
    }
  }

  static async findById(id: string): Promise<PoolMetric | null> {
    const query = "SELECT * FROM pool_metrics WHERE id = $1";

    try {
      const result = await db.query(query, [id]);
      return result.rows.length > 0
        ? this.mapRowToMetric(result.rows[0])
        : null;
    } catch (error) {
      logger.error("Failed to find pool metric by ID:", error);
      throw error;
    }
  }

  static async findLatestForPool(poolId: string): Promise<PoolMetric | null> {
    const query = `
      SELECT * FROM pool_metrics 
      WHERE pool_id = $1 
      ORDER BY calculated_at DESC 
      LIMIT 1
    `;

    try {
      const result = await db.query(query, [poolId]);
      return result.rows.length > 0
        ? this.mapRowToMetric(result.rows[0])
        : null;
    } catch (error) {
      logger.error("Failed to find latest pool metric:", error);
      throw error;
    }
  }

  static async findMany(filters: MetricFilters = {}): Promise<PoolMetric[]> {
    let query = "SELECT * FROM pool_metrics WHERE 1=1";
    const values: any[] = [];
    let paramCount = 0;

    // Apply filters
    if (filters.pool_id) {
      query += ` AND pool_id = $${++paramCount}`;
      values.push(filters.pool_id);
    }

    if (filters.from_date) {
      query += ` AND calculated_at >= $${++paramCount}`;
      values.push(filters.from_date);
    }

    if (filters.to_date) {
      query += ` AND calculated_at <= $${++paramCount}`;
      values.push(filters.to_date);
    }

    // Apply ordering
    const orderBy = filters.order_by || "calculated_at";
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
      return result.rows.map(this.mapRowToMetric);
    } catch (error) {
      logger.error("Failed to find pool metrics:", error);
      throw error;
    }
  }

  static async getHistoryForPool(
    poolId: string,
    days: number = 30
  ): Promise<PoolMetric[]> {
    const query = `
      SELECT * FROM pool_metrics 
      WHERE pool_id = $1 
        AND calculated_at >= NOW() - INTERVAL '${days} days'
      ORDER BY calculated_at DESC
    `;

    try {
      const result = await db.query(query, [poolId]);
      return result.rows.map(this.mapRowToMetric);
    } catch (error) {
      logger.error("Failed to get pool metrics history:", error);
      throw error;
    }
  }

  static async getAverageMetrics(
    poolId: string,
    days: number = 7
  ): Promise<{
    avg_liquidity_depth: bigint;
    avg_volume_24h: bigint;
    avg_volatility_score: number;
    avg_slippage: number;
  } | null> {
    const query = `
      SELECT 
        AVG(liquidity_depth::numeric) as avg_liquidity_depth,
        AVG(volume_24h::numeric) as avg_volume_24h,
        AVG(volatility_score) as avg_volatility_score,
        AVG(avg_slippage) as avg_slippage
      FROM pool_metrics 
      WHERE pool_id = $1 
        AND calculated_at >= NOW() - INTERVAL '${days} days'
    `;

    try {
      const result = await db.query(query, [poolId]);

      if (result.rows.length === 0 || !result.rows[0].avg_liquidity_depth) {
        return null;
      }

      const row = result.rows[0];
      return {
        avg_liquidity_depth: BigInt(
          Math.floor(parseFloat(row.avg_liquidity_depth))
        ),
        avg_volume_24h: BigInt(Math.floor(parseFloat(row.avg_volume_24h))),
        avg_volatility_score: parseFloat(row.avg_volatility_score),
        avg_slippage: parseFloat(row.avg_slippage),
      };
    } catch (error) {
      logger.error("Failed to get average pool metrics:", error);
      throw error;
    }
  }

  static async deleteOldMetrics(
    daysToKeep: number = 90,
    client?: PoolClient
  ): Promise<number> {
    const query = `
      DELETE FROM pool_metrics 
      WHERE calculated_at < NOW() - INTERVAL '${daysToKeep} days'
    `;

    try {
      const result = client ? await client.query(query) : await db.query(query);

      const deletedCount = result.rowCount || 0;
      logger.info("Old pool metrics deleted", {
        deleted_count: deletedCount,
        days_kept: daysToKeep,
      });
      return deletedCount;
    } catch (error) {
      logger.error("Failed to delete old pool metrics:", error);
      throw error;
    }
  }

  static async batchCreate(
    metrics: CreatePoolMetricData[],
    client?: PoolClient
  ): Promise<PoolMetric[]> {
    if (metrics.length === 0) {
      return [];
    }

    const values: any[] = [];
    const valueStrings: string[] = [];

    metrics.forEach((metric, index) => {
      const baseIndex = index * 6;
      valueStrings.push(
        `($${baseIndex + 1}, $${baseIndex + 2}, $${baseIndex + 3}, $${
          baseIndex + 4
        }, $${baseIndex + 5}, $${baseIndex + 6})`
      );
      values.push(
        metric.pool_id,
        metric.liquidity_depth.toString(),
        metric.volume_24h.toString(),
        metric.volatility_score,
        metric.avg_slippage,
        metric.calculated_at
      );
    });

    const query = `
      INSERT INTO pool_metrics (
        pool_id, liquidity_depth, volume_24h, volatility_score, 
        avg_slippage, calculated_at
      ) VALUES ${valueStrings.join(", ")}
      RETURNING *
    `;

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      const createdMetrics = result.rows.map(this.mapRowToMetric);
      logger.info("Pool metrics batch created successfully", {
        count: createdMetrics.length,
      });
      return createdMetrics;
    } catch (error) {
      logger.error("Failed to batch create pool metrics:", error);
      throw error;
    }
  }

  static async getLatestMetricsForAllPools(): Promise<Map<string, PoolMetric>> {
    const query = `
      SELECT DISTINCT ON (pool_id) *
      FROM pool_metrics
      ORDER BY pool_id, calculated_at DESC
    `;

    try {
      const result = await db.query(query);
      const metricsMap = new Map<string, PoolMetric>();

      result.rows.forEach((row) => {
        const metric = this.mapRowToMetric(row);
        metricsMap.set(metric.pool_id, metric);
      });

      return metricsMap;
    } catch (error) {
      logger.error("Failed to get latest metrics for all pools:", error);
      throw error;
    }
  }

  private static mapRowToMetric(row: any): PoolMetric {
    return {
      id: row.id,
      pool_id: row.pool_id,
      liquidity_depth: BigInt(row.liquidity_depth),
      volume_24h: BigInt(row.volume_24h),
      volatility_score: row.volatility_score,
      avg_slippage: row.avg_slippage,
      calculated_at: new Date(row.calculated_at),
      created_at: new Date(row.created_at),
    };
  }
}
