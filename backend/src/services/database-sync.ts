import { PoolClient } from "pg";
import { db } from "../config/database";
import { logger } from "../utils/logger";
import { PoolModel } from "../models/Pool";
import { PositionModel } from "../models/Position";
import { PoolMetricModel } from "../models/PoolMetric";
import { RewardModel } from "../models/Reward";
import {
  Pool,
  Position,
  PoolMetric,
  Reward,
  CreatePoolData,
  CreatePositionData,
  CreatePoolMetricData,
  CreateRewardData,
} from "../models/types";

export interface ContractPoolData {
  stellar_pool_id: string;
  asset_a: string;
  asset_b: string;
  base_rate: bigint;
  corridor_weight: number;
  total_liquidity: bigint;
  health_score: number;
  active: boolean;
}

export interface ContractPositionData {
  user_address: string;
  pool_id: string;
  amount: bigint;
  entry_time: Date;
  last_claim?: Date;
  accumulated_rewards: bigint;
  time_weighted_score: bigint;
}

export interface ContractMetricData {
  pool_id: string;
  liquidity_depth: bigint;
  volume_24h: bigint;
  volatility_score: number;
  avg_slippage: number;
  calculated_at: Date;
}

export interface SyncResult {
  pools_synced: number;
  positions_synced: number;
  metrics_synced: number;
  rewards_synced: number;
  errors: string[];
}

export class DatabaseSyncService {
  private syncInProgress = false;
  private lastSyncTime: Date | null = null;

  async syncFromContracts(contractData: {
    pools?: ContractPoolData[];
    positions?: ContractPositionData[];
    metrics?: ContractMetricData[];
    rewards?: CreateRewardData[];
  }): Promise<SyncResult> {
    if (this.syncInProgress) {
      throw new Error("Sync already in progress");
    }

    this.syncInProgress = true;
    const result: SyncResult = {
      pools_synced: 0,
      positions_synced: 0,
      metrics_synced: 0,
      rewards_synced: 0,
      errors: [],
    };

    try {
      await db.transaction(async (client) => {
        // Sync pools
        if (contractData.pools) {
          result.pools_synced = await this.syncPools(
            contractData.pools,
            client
          );
        }

        // Sync positions
        if (contractData.positions) {
          result.positions_synced = await this.syncPositions(
            contractData.positions,
            client
          );
        }

        // Sync metrics
        if (contractData.metrics) {
          result.metrics_synced = await this.syncMetrics(
            contractData.metrics,
            client
          );
        }

        // Sync rewards
        if (contractData.rewards) {
          result.rewards_synced = await this.syncRewards(
            contractData.rewards,
            client
          );
        }
      });

      this.lastSyncTime = new Date();
      logger.info("Database sync completed successfully", result);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      result.errors.push(errorMessage);
      logger.error("Database sync failed:", error);
    } finally {
      this.syncInProgress = false;
    }

    return result;
  }

  private async syncPools(
    contractPools: ContractPoolData[],
    client: PoolClient
  ): Promise<number> {
    let syncedCount = 0;

    for (const contractPool of contractPools) {
      try {
        // Check if pool exists
        const existingPool = await PoolModel.findByStellarId(
          contractPool.stellar_pool_id
        );

        if (existingPool) {
          // Update existing pool
          await PoolModel.update(
            existingPool.id,
            {
              base_rate: contractPool.base_rate,
              corridor_weight: contractPool.corridor_weight,
              total_liquidity: contractPool.total_liquidity,
              health_score: contractPool.health_score,
              active: contractPool.active,
            },
            client
          );
        } else {
          // Create new pool
          const createData: CreatePoolData = {
            stellar_pool_id: contractPool.stellar_pool_id,
            asset_a: contractPool.asset_a,
            asset_b: contractPool.asset_b,
            base_rate: contractPool.base_rate,
            corridor_weight: contractPool.corridor_weight,
            total_liquidity: contractPool.total_liquidity,
            health_score: contractPool.health_score,
            active: contractPool.active,
          };
          await PoolModel.create(createData, client);
        }

        syncedCount++;
      } catch (error) {
        logger.error("Failed to sync pool:", {
          stellar_pool_id: contractPool.stellar_pool_id,
          error,
        });
      }
    }

    return syncedCount;
  }

  private async syncPositions(
    contractPositions: ContractPositionData[],
    client: PoolClient
  ): Promise<number> {
    let syncedCount = 0;

    for (const contractPosition of contractPositions) {
      try {
        // Find the pool by stellar_pool_id to get the database pool_id
        const pool = await PoolModel.findByStellarId(contractPosition.pool_id);
        if (!pool) {
          logger.warn("Pool not found for position sync:", {
            pool_id: contractPosition.pool_id,
          });
          continue;
        }

        const createData: CreatePositionData = {
          user_address: contractPosition.user_address,
          pool_id: pool.id,
          amount: contractPosition.amount,
          entry_time: contractPosition.entry_time,
          last_claim: contractPosition.last_claim,
          accumulated_rewards: contractPosition.accumulated_rewards,
          time_weighted_score: contractPosition.time_weighted_score,
        };

        // This will create or update the position due to the UPSERT logic
        await PositionModel.create(createData, client);
        syncedCount++;
      } catch (error) {
        logger.error("Failed to sync position:", {
          user_address: contractPosition.user_address,
          pool_id: contractPosition.pool_id,
          error,
        });
      }
    }

    return syncedCount;
  }

  private async syncMetrics(
    contractMetrics: ContractMetricData[],
    client: PoolClient
  ): Promise<number> {
    const metricsToCreate: CreatePoolMetricData[] = [];

    for (const contractMetric of contractMetrics) {
      try {
        // Find the pool by stellar_pool_id to get the database pool_id
        const pool = await PoolModel.findByStellarId(contractMetric.pool_id);
        if (!pool) {
          logger.warn("Pool not found for metric sync:", {
            pool_id: contractMetric.pool_id,
          });
          continue;
        }

        // Check if this metric already exists (avoid duplicates)
        const existingMetrics = await PoolMetricModel.findMany({
          pool_id: pool.id,
          from_date: contractMetric.calculated_at,
          to_date: contractMetric.calculated_at,
          limit: 1,
        });

        if (existingMetrics.length === 0) {
          metricsToCreate.push({
            pool_id: pool.id,
            liquidity_depth: contractMetric.liquidity_depth,
            volume_24h: contractMetric.volume_24h,
            volatility_score: contractMetric.volatility_score,
            avg_slippage: contractMetric.avg_slippage,
            calculated_at: contractMetric.calculated_at,
          });
        }
      } catch (error) {
        logger.error("Failed to prepare metric for sync:", {
          pool_id: contractMetric.pool_id,
          error,
        });
      }
    }

    if (metricsToCreate.length > 0) {
      await PoolMetricModel.batchCreate(metricsToCreate, client);
    }

    return metricsToCreate.length;
  }

  private async syncRewards(
    contractRewards: CreateRewardData[],
    client: PoolClient
  ): Promise<number> {
    const rewardsToCreate: CreateRewardData[] = [];

    for (const contractReward of contractRewards) {
      try {
        // Find the pool by stellar_pool_id to get the database pool_id
        const pool = await PoolModel.findByStellarId(contractReward.pool_id);
        if (!pool) {
          logger.warn("Pool not found for reward sync:", {
            pool_id: contractReward.pool_id,
          });
          continue;
        }

        rewardsToCreate.push({
          ...contractReward,
          pool_id: pool.id, // Use database pool_id
        });
      } catch (error) {
        logger.error("Failed to prepare reward for sync:", {
          user_address: contractReward.user_address,
          pool_id: contractReward.pool_id,
          error,
        });
      }
    }

    if (rewardsToCreate.length > 0) {
      await RewardModel.batchCreate(rewardsToCreate, client);
    }

    return rewardsToCreate.length;
  }

  async syncPoolHealthScores(): Promise<number> {
    try {
      // Get latest metrics for all pools
      const latestMetrics = await PoolMetricModel.getLatestMetricsForAllPools();
      let updatedCount = 0;

      await db.transaction(async (client) => {
        for (const [poolId, metric] of latestMetrics) {
          try {
            // Calculate health score based on metrics
            const healthScore = this.calculateHealthScore(metric);

            await PoolModel.update(
              poolId,
              { health_score: healthScore },
              client
            );
            updatedCount++;
          } catch (error) {
            logger.error("Failed to update pool health score:", {
              pool_id: poolId,
              error,
            });
          }
        }
      });

      logger.info("Pool health scores updated", {
        updated_count: updatedCount,
      });
      return updatedCount;
    } catch (error) {
      logger.error("Failed to sync pool health scores:", error);
      throw error;
    }
  }

  private calculateHealthScore(metric: PoolMetric): number {
    // Health score calculation based on design document
    const liquidityWeight = 4000; // 40%
    const volumeWeight = 3000; // 30%
    const stabilityWeight = 2000; // 20%
    const efficiencyWeight = 1000; // 10%

    // Normalize metrics (simplified normalization)
    const normalizedLiquidity = Math.min(
      10000,
      Number(metric.liquidity_depth) / 1000000
    ); // Normalize to 0-10000
    const normalizedVolume = Math.min(
      10000,
      Number(metric.volume_24h) / 100000
    );
    const normalizedStability = 10000 - metric.volatility_score; // Invert volatility
    const normalizedEfficiency = 10000 - metric.avg_slippage;

    const healthScore = Math.floor(
      (liquidityWeight * normalizedLiquidity +
        volumeWeight * normalizedVolume +
        stabilityWeight * normalizedStability +
        efficiencyWeight * normalizedEfficiency) /
        10000
    );

    return Math.max(0, Math.min(10000, healthScore));
  }

  async cleanupOldData(daysToKeep: number = 90): Promise<{
    metrics_deleted: number;
    rewards_cleaned: number;
  }> {
    try {
      const result = await db.transaction(async (client) => {
        // Clean up old metrics
        const metricsDeleted = await PoolMetricModel.deleteOldMetrics(
          daysToKeep,
          client
        );

        // Update time-weighted scores for active positions
        const rewardsUpdated = await PositionModel.updateTimeWeightedScores(
          client
        );

        return {
          metrics_deleted: metricsDeleted,
          rewards_cleaned: rewardsUpdated,
        };
      });

      logger.info("Database cleanup completed", result);
      return result;
    } catch (error) {
      logger.error("Failed to cleanup old data:", error);
      throw error;
    }
  }

  getLastSyncTime(): Date | null {
    return this.lastSyncTime;
  }

  isSyncInProgress(): boolean {
    return this.syncInProgress;
  }
}

export const databaseSyncService = new DatabaseSyncService();
