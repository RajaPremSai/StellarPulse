import { PoolClient } from "pg";
import { db } from "../config/database";
import { logger } from "../utils/logger";
import {
  Position,
  CreatePositionData,
  UpdatePositionData,
  PositionFilters,
  UserPositionSummary,
} from "./types";

export class PositionModel {
  static async create(
    data: CreatePositionData,
    client?: PoolClient
  ): Promise<Position> {
    const query = `
      INSERT INTO positions (
        user_address, pool_id, amount, entry_time, last_claim,
        accumulated_rewards, time_weighted_score
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (user_address, pool_id) 
      DO UPDATE SET 
        amount = EXCLUDED.amount,
        entry_time = CASE 
          WHEN positions.amount = 0 THEN EXCLUDED.entry_time 
          ELSE positions.entry_time 
        END,
        accumulated_rewards = EXCLUDED.accumulated_rewards,
        time_weighted_score = EXCLUDED.time_weighted_score,
        updated_at = NOW()
      RETURNING *
    `;

    const values = [
      data.user_address,
      data.pool_id,
      data.amount.toString(),
      data.entry_time,
      data.last_claim || null,
      (data.accumulated_rewards || 0n).toString(),
      (data.time_weighted_score || 0n).toString(),
    ];

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      const position = this.mapRowToPosition(result.rows[0]);
      logger.info("Position created/updated successfully", {
        position_id: position.id,
        user_address: position.user_address,
        pool_id: position.pool_id,
      });
      return position;
    } catch (error) {
      logger.error("Failed to create/update position:", error);
      throw error;
    }
  }

  static async findById(id: string): Promise<Position | null> {
    const query = "SELECT * FROM positions WHERE id = $1";

    try {
      const result = await db.query(query, [id]);
      return result.rows.length > 0
        ? this.mapRowToPosition(result.rows[0])
        : null;
    } catch (error) {
      logger.error("Failed to find position by ID:", error);
      throw error;
    }
  }

  static async findByUserAndPool(
    userAddress: string,
    poolId: string
  ): Promise<Position | null> {
    const query =
      "SELECT * FROM positions WHERE user_address = $1 AND pool_id = $2";

    try {
      const result = await db.query(query, [userAddress, poolId]);
      return result.rows.length > 0
        ? this.mapRowToPosition(result.rows[0])
        : null;
    } catch (error) {
      logger.error("Failed to find position by user and pool:", error);
      throw error;
    }
  }

  static async findMany(filters: PositionFilters = {}): Promise<Position[]> {
    let query = "SELECT * FROM positions WHERE 1=1";
    const values: any[] = [];
    let paramCount = 0;

    // Apply filters
    if (filters.user_address) {
      query += ` AND user_address = $${++paramCount}`;
      values.push(filters.user_address);
    }

    if (filters.pool_id) {
      query += ` AND pool_id = $${++paramCount}`;
      values.push(filters.pool_id);
    }

    if (filters.min_amount !== undefined) {
      query += ` AND amount >= $${++paramCount}`;
      values.push(filters.min_amount.toString());
    }

    if (filters.has_rewards !== undefined) {
      if (filters.has_rewards) {
        query += ` AND accumulated_rewards > 0`;
      } else {
        query += ` AND accumulated_rewards = 0`;
      }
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
      return result.rows.map(this.mapRowToPosition);
    } catch (error) {
      logger.error("Failed to find positions:", error);
      throw error;
    }
  }

  static async update(
    id: string,
    data: UpdatePositionData,
    client?: PoolClient
  ): Promise<Position | null> {
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 0;

    if (data.amount !== undefined) {
      updates.push(`amount = $${++paramCount}`);
      values.push(data.amount.toString());
    }

    if (data.last_claim !== undefined) {
      updates.push(`last_claim = $${++paramCount}`);
      values.push(data.last_claim);
    }

    if (data.accumulated_rewards !== undefined) {
      updates.push(`accumulated_rewards = $${++paramCount}`);
      values.push(data.accumulated_rewards.toString());
    }

    if (data.time_weighted_score !== undefined) {
      updates.push(`time_weighted_score = $${++paramCount}`);
      values.push(data.time_weighted_score.toString());
    }

    if (updates.length === 0) {
      throw new Error("No fields to update");
    }

    const query = `
      UPDATE positions 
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

      const position = this.mapRowToPosition(result.rows[0]);
      logger.info("Position updated successfully", {
        position_id: position.id,
      });
      return position;
    } catch (error) {
      logger.error("Failed to update position:", error);
      throw error;
    }
  }

  static async delete(id: string, client?: PoolClient): Promise<boolean> {
    const query = "DELETE FROM positions WHERE id = $1";

    try {
      const result = client
        ? await client.query(query, [id])
        : await db.query(query, [id]);

      const deleted = result.rowCount > 0;
      if (deleted) {
        logger.info("Position deleted successfully", { position_id: id });
      }
      return deleted;
    } catch (error) {
      logger.error("Failed to delete position:", error);
      throw error;
    }
  }

  static async getUserSummary(
    userAddress: string
  ): Promise<UserPositionSummary | null> {
    const query = `
      SELECT 
        pos.*,
        p.stellar_pool_id,
        p.asset_a,
        p.asset_b,
        COALESCE(SUM(r.amount) FILTER (WHERE r.claimed = false), 0) as unclaimed_rewards
      FROM positions pos
      JOIN pools p ON p.id = pos.pool_id
      LEFT JOIN rewards r ON r.user_address = pos.user_address AND r.pool_id = pos.pool_id
      WHERE pos.user_address = $1 AND pos.amount > 0
      GROUP BY pos.id, p.stellar_pool_id, p.asset_a, p.asset_b
      ORDER BY pos.created_at DESC
    `;

    try {
      const result = await db.query(query, [userAddress]);

      if (result.rows.length === 0) {
        return null;
      }

      const positions = result.rows.map((row) => ({
        pool_id: row.pool_id,
        stellar_pool_id: row.stellar_pool_id,
        asset_pair: `${row.asset_a}/${row.asset_b}`,
        position: this.mapRowToPosition(row),
        unclaimed_amount: BigInt(row.unclaimed_rewards || "0"),
      }));

      const totalLiquidity = positions.reduce(
        (sum, pos) => sum + pos.position.amount,
        0n
      );

      const totalRewards = positions.reduce(
        (sum, pos) => sum + pos.position.accumulated_rewards,
        0n
      );

      const unclaimedRewards = positions.reduce(
        (sum, pos) => sum + pos.unclaimed_amount,
        0n
      );

      return {
        user_address: userAddress,
        total_positions: positions.length,
        total_liquidity: totalLiquidity,
        total_rewards: totalRewards,
        unclaimed_rewards: unclaimedRewards,
        pools: positions,
      };
    } catch (error) {
      logger.error("Failed to get user position summary:", error);
      throw error;
    }
  }

  static async updateTimeWeightedScores(client?: PoolClient): Promise<number> {
    const query = `
      UPDATE positions 
      SET time_weighted_score = CASE
        WHEN amount > 0 THEN 
          amount * GREATEST(1, EXTRACT(EPOCH FROM (NOW() - entry_time)) / 86400)
        ELSE 0
      END,
      updated_at = NOW()
      WHERE amount > 0
    `;

    try {
      const result = client ? await client.query(query) : await db.query(query);

      const updatedCount = result.rowCount || 0;
      logger.info("Time-weighted scores updated", {
        updated_positions: updatedCount,
      });
      return updatedCount;
    } catch (error) {
      logger.error("Failed to update time-weighted scores:", error);
      throw error;
    }
  }

  static async getActivePositionsForPool(poolId: string): Promise<Position[]> {
    const query = `
      SELECT * FROM positions 
      WHERE pool_id = $1 AND amount > 0
      ORDER BY entry_time ASC
    `;

    try {
      const result = await db.query(query, [poolId]);
      return result.rows.map(this.mapRowToPosition);
    } catch (error) {
      logger.error("Failed to get active positions for pool:", error);
      throw error;
    }
  }

  private static mapRowToPosition(row: any): Position {
    return {
      id: row.id,
      user_address: row.user_address,
      pool_id: row.pool_id,
      amount: BigInt(row.amount),
      entry_time: new Date(row.entry_time),
      last_claim: row.last_claim ? new Date(row.last_claim) : null,
      accumulated_rewards: BigInt(row.accumulated_rewards),
      time_weighted_score: BigInt(row.time_weighted_score),
      created_at: new Date(row.created_at),
      updated_at: new Date(row.updated_at),
    };
  }
}
