import { PoolClient } from "pg";
import { db } from "../config/database";
import { logger } from "../utils/logger";
import {
  Reward,
  CreateRewardData,
  UpdateRewardData,
  RewardFilters,
} from "./types";

export class RewardModel {
  static async create(
    data: CreateRewardData,
    client?: PoolClient
  ): Promise<Reward> {
    const query = `
      INSERT INTO rewards (
        user_address, pool_id, amount, asset_code, earned_at, claimed, claimed_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING *
    `;

    const values = [
      data.user_address,
      data.pool_id,
      data.amount.toString(),
      data.asset_code,
      data.earned_at,
      data.claimed || false,
      data.claimed_at || null,
    ];

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      const reward = this.mapRowToReward(result.rows[0]);
      logger.info("Reward created successfully", {
        reward_id: reward.id,
        user_address: reward.user_address,
        amount: reward.amount.toString(),
        asset_code: reward.asset_code,
      });
      return reward;
    } catch (error) {
      logger.error("Failed to create reward:", error);
      throw error;
    }
  }

  static async findById(id: string): Promise<Reward | null> {
    const query = "SELECT * FROM rewards WHERE id = $1";

    try {
      const result = await db.query(query, [id]);
      return result.rows.length > 0
        ? this.mapRowToReward(result.rows[0])
        : null;
    } catch (error) {
      logger.error("Failed to find reward by ID:", error);
      throw error;
    }
  }

  static async findMany(filters: RewardFilters = {}): Promise<Reward[]> {
    let query = "SELECT * FROM rewards WHERE 1=1";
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

    if (filters.claimed !== undefined) {
      query += ` AND claimed = $${++paramCount}`;
      values.push(filters.claimed);
    }

    if (filters.asset_code) {
      query += ` AND asset_code = $${++paramCount}`;
      values.push(filters.asset_code);
    }

    if (filters.from_date) {
      query += ` AND earned_at >= $${++paramCount}`;
      values.push(filters.from_date);
    }

    if (filters.to_date) {
      query += ` AND earned_at <= $${++paramCount}`;
      values.push(filters.to_date);
    }

    // Apply ordering
    const orderBy = filters.order_by || "earned_at";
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
      return result.rows.map(this.mapRowToReward);
    } catch (error) {
      logger.error("Failed to find rewards:", error);
      throw error;
    }
  }

  static async update(
    id: string,
    data: UpdateRewardData,
    client?: PoolClient
  ): Promise<Reward | null> {
    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 0;

    if (data.claimed !== undefined) {
      updates.push(`claimed = $${++paramCount}`);
      values.push(data.claimed);
    }

    if (data.claimed_at !== undefined) {
      updates.push(`claimed_at = $${++paramCount}`);
      values.push(data.claimed_at);
    }

    if (updates.length === 0) {
      throw new Error("No fields to update");
    }

    const query = `
      UPDATE rewards 
      SET ${updates.join(", ")}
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

      const reward = this.mapRowToReward(result.rows[0]);
      logger.info("Reward updated successfully", { reward_id: reward.id });
      return reward;
    } catch (error) {
      logger.error("Failed to update reward:", error);
      throw error;
    }
  }

  static async markAsClaimed(
    rewardIds: string[],
    client?: PoolClient
  ): Promise<Reward[]> {
    if (rewardIds.length === 0) {
      return [];
    }

    const placeholders = rewardIds
      .map((_, index) => `$${index + 1}`)
      .join(", ");
    const query = `
      UPDATE rewards 
      SET claimed = true, claimed_at = NOW()
      WHERE id IN (${placeholders}) AND claimed = false
      RETURNING *
    `;

    try {
      const result = client
        ? await client.query(query, rewardIds)
        : await db.query(query, rewardIds);

      const claimedRewards = result.rows.map(this.mapRowToReward);
      logger.info("Rewards marked as claimed", {
        count: claimedRewards.length,
        reward_ids: rewardIds,
      });
      return claimedRewards;
    } catch (error) {
      logger.error("Failed to mark rewards as claimed:", error);
      throw error;
    }
  }

  static async getUnclaimedForUser(userAddress: string): Promise<Reward[]> {
    const query = `
      SELECT * FROM rewards 
      WHERE user_address = $1 AND claimed = false
      ORDER BY earned_at ASC
    `;

    try {
      const result = await db.query(query, [userAddress]);
      return result.rows.map(this.mapRowToReward);
    } catch (error) {
      logger.error("Failed to get unclaimed rewards for user:", error);
      throw error;
    }
  }

  static async getUnclaimedSummaryForUser(userAddress: string): Promise<{
    total_unclaimed: bigint;
    by_asset: Array<{ asset_code: string; amount: bigint; count: number }>;
  }> {
    const query = `
      SELECT 
        asset_code,
        SUM(amount) as total_amount,
        COUNT(*) as reward_count
      FROM rewards 
      WHERE user_address = $1 AND claimed = false
      GROUP BY asset_code
      ORDER BY total_amount DESC
    `;

    try {
      const result = await db.query(query, [userAddress]);

      const byAsset = result.rows.map((row) => ({
        asset_code: row.asset_code,
        amount: BigInt(row.total_amount),
        count: parseInt(row.reward_count),
      }));

      const totalUnclaimed = byAsset.reduce(
        (sum, asset) => sum + asset.amount,
        0n
      );

      return {
        total_unclaimed: totalUnclaimed,
        by_asset: byAsset,
      };
    } catch (error) {
      logger.error("Failed to get unclaimed rewards summary:", error);
      throw error;
    }
  }

  static async batchCreate(
    rewards: CreateRewardData[],
    client?: PoolClient
  ): Promise<Reward[]> {
    if (rewards.length === 0) {
      return [];
    }

    const values: any[] = [];
    const valueStrings: string[] = [];

    rewards.forEach((reward, index) => {
      const baseIndex = index * 7;
      valueStrings.push(
        `($${baseIndex + 1}, $${baseIndex + 2}, $${baseIndex + 3}, $${
          baseIndex + 4
        }, $${baseIndex + 5}, $${baseIndex + 6}, $${baseIndex + 7})`
      );
      values.push(
        reward.user_address,
        reward.pool_id,
        reward.amount.toString(),
        reward.asset_code,
        reward.earned_at,
        reward.claimed || false,
        reward.claimed_at || null
      );
    });

    const query = `
      INSERT INTO rewards (
        user_address, pool_id, amount, asset_code, earned_at, claimed, claimed_at
      ) VALUES ${valueStrings.join(", ")}
      RETURNING *
    `;

    try {
      const result = client
        ? await client.query(query, values)
        : await db.query(query, values);

      const createdRewards = result.rows.map(this.mapRowToReward);
      logger.info("Rewards batch created successfully", {
        count: createdRewards.length,
      });
      return createdRewards;
    } catch (error) {
      logger.error("Failed to batch create rewards:", error);
      throw error;
    }
  }

  static async getRewardStatistics(poolId?: string): Promise<{
    total_rewards_distributed: bigint;
    total_rewards_claimed: bigint;
    total_rewards_unclaimed: bigint;
    unique_recipients: number;
    by_asset: Array<{
      asset_code: string;
      total_distributed: bigint;
      total_claimed: bigint;
      total_unclaimed: bigint;
    }>;
  }> {
    let query = `
      SELECT 
        asset_code,
        SUM(amount) as total_distributed,
        SUM(CASE WHEN claimed THEN amount ELSE 0 END) as total_claimed,
        SUM(CASE WHEN NOT claimed THEN amount ELSE 0 END) as total_unclaimed,
        COUNT(DISTINCT user_address) as unique_recipients
      FROM rewards
    `;

    const values: any[] = [];
    if (poolId) {
      query += " WHERE pool_id = $1";
      values.push(poolId);
    }

    query += " GROUP BY asset_code ORDER BY total_distributed DESC";

    try {
      const result = await db.query(query, values);

      const byAsset = result.rows.map((row) => ({
        asset_code: row.asset_code,
        total_distributed: BigInt(row.total_distributed),
        total_claimed: BigInt(row.total_claimed),
        total_unclaimed: BigInt(row.total_unclaimed),
      }));

      const totals = byAsset.reduce(
        (acc, asset) => ({
          total_rewards_distributed:
            acc.total_rewards_distributed + asset.total_distributed,
          total_rewards_claimed:
            acc.total_rewards_claimed + asset.total_claimed,
          total_rewards_unclaimed:
            acc.total_rewards_unclaimed + asset.total_unclaimed,
        }),
        {
          total_rewards_distributed: 0n,
          total_rewards_claimed: 0n,
          total_rewards_unclaimed: 0n,
        }
      );

      // Get unique recipients count
      let recipientsQuery =
        "SELECT COUNT(DISTINCT user_address) as unique_recipients FROM rewards";
      if (poolId) {
        recipientsQuery += " WHERE pool_id = $1";
      }

      const recipientsResult = await db.query(recipientsQuery, values);
      const uniqueRecipients = parseInt(
        recipientsResult.rows[0]?.unique_recipients || "0"
      );

      return {
        ...totals,
        unique_recipients: uniqueRecipients,
        by_asset: byAsset,
      };
    } catch (error) {
      logger.error("Failed to get reward statistics:", error);
      throw error;
    }
  }

  private static mapRowToReward(row: any): Reward {
    return {
      id: row.id,
      user_address: row.user_address,
      pool_id: row.pool_id,
      amount: BigInt(row.amount),
      asset_code: row.asset_code,
      earned_at: new Date(row.earned_at),
      claimed_at: row.claimed_at ? new Date(row.claimed_at) : null,
      claimed: row.claimed,
      created_at: new Date(row.created_at),
    };
  }
}
