import React from "react";
import {
  TrendingUpIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  WalletIcon,
} from "lucide-react";
import { RewardData, PoolData } from "../types";
import {
  formatCurrency,
  formatTimeAgo,
  formatAssetPair,
} from "../utils/format";
import { useWallet } from "../contexts/WalletContext";
import { useRewardClaiming } from "../hooks/useRewardClaiming";

interface RewardDisplayProps {
  rewards: RewardData[];
  pools: PoolData[];
  onClaimReward?: (rewardId: string) => void;
  loading?: boolean;
}

const RewardDisplay: React.FC<RewardDisplayProps> = ({
  rewards,
  pools,
  onClaimReward,
  loading = false,
}) => {
  const { isConnected } = useWallet();
  const { isClaimingRewards, claimRewards } = useRewardClaiming();

  const getPoolData = (poolId: string) => {
    return pools.find((pool) => pool.id === poolId);
  };

  const handleClaimReward = async (reward: RewardData) => {
    // Use the wallet integration to claim rewards
    const success = await claimRewards({
      contractAddress:
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R", // Example contract address
      amount: reward.amount.toString(),
      assetCode: reward.assetCode,
      assetIssuer:
        reward.assetCode === "XLM"
          ? undefined
          : "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4", // Example issuer
    });

    // Call the optional callback if provided
    if (success && onClaimReward) {
      onClaimReward(reward.id);
    }
  };

  const unclaimedRewards = rewards.filter((reward) => !reward.claimed);
  const claimedRewards = rewards.filter((reward) => reward.claimed);
  const totalUnclaimed = unclaimedRewards.reduce(
    (sum, reward) => sum + reward.amount,
    0
  );
  const totalClaimed = claimedRewards.reduce(
    (sum, reward) => sum + reward.amount,
    0
  );

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/4"></div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-20 bg-gray-100 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-liquidity-50 rounded-lg border border-liquidity-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-liquidity-600 rounded-full flex items-center justify-center">
              <TrendingUpIcon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-liquidity-900">
                Available Rewards
              </h3>
              <p className="text-sm text-liquidity-600">Ready to claim</p>
            </div>
          </div>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-3xl font-bold text-liquidity-900">
                {formatCurrency(totalUnclaimed)}
              </p>
              <p className="text-sm text-liquidity-600 mt-1">
                {unclaimedRewards.length} reward
                {unclaimedRewards.length !== 1 ? "s" : ""}
              </p>
            </div>
            {totalUnclaimed > 0 && isConnected && (
              <button
                onClick={() => {
                  // Claim all unclaimed rewards
                  unclaimedRewards.forEach((reward) =>
                    handleClaimReward(reward)
                  );
                }}
                disabled={isClaimingRewards}
                className="px-4 py-2 bg-liquidity-600 text-white rounded-md hover:bg-liquidity-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
              >
                {isClaimingRewards ? "Claiming..." : "Claim All"}
              </button>
            )}
            {totalUnclaimed > 0 && !isConnected && (
              <div className="flex items-center text-gray-500 text-sm">
                <WalletIcon className="w-4 h-4 mr-1" />
                Connect wallet to claim
              </div>
            )}
          </div>
        </div>

        <div className="bg-gray-50 rounded-lg border border-gray-200 p-6">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 bg-gray-600 rounded-full flex items-center justify-center">
              <CheckCircleIcon className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 className="text-lg font-semibold text-gray-900">
                Total Claimed
              </h3>
              <p className="text-sm text-gray-600">Lifetime earnings</p>
            </div>
          </div>
          <div>
            <p className="text-3xl font-bold text-gray-900">
              {formatCurrency(totalClaimed)}
            </p>
            <p className="text-sm text-gray-600 mt-1">
              {claimedRewards.length} reward
              {claimedRewards.length !== 1 ? "s" : ""} claimed
            </p>
          </div>
        </div>
      </div>

      {/* Unclaimed Rewards */}
      {unclaimedRewards.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              Unclaimed Rewards ({unclaimedRewards.length})
            </h3>
          </div>
          <div className="divide-y divide-gray-200">
            {unclaimedRewards.map((reward) => {
              const pool = getPoolData(reward.poolId);
              if (!pool) return null;

              return (
                <div
                  key={reward.id}
                  className="p-6 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <div className="w-12 h-12 bg-liquidity-100 rounded-full flex items-center justify-center">
                        <TrendingUpIcon className="h-6 w-6 text-liquidity-600" />
                      </div>
                      <div>
                        <h4 className="font-medium text-gray-900">
                          {formatAssetPair(
                            pool.assetPair.assetACode,
                            pool.assetPair.assetBCode
                          )}{" "}
                          Pool Reward
                        </h4>
                        <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                          <div className="flex items-center gap-1">
                            <CalendarIcon className="h-4 w-4" />
                            Earned {formatTimeAgo(reward.earnedAt)}
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="w-2 h-2 bg-liquidity-500 rounded-full"></span>
                            {reward.assetCode}
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="text-right">
                        <p className="text-lg font-semibold text-liquidity-900">
                          {formatCurrency(reward.amount)}
                        </p>
                        <p className="text-sm text-gray-500">
                          {reward.assetCode}
                        </p>
                      </div>
                      {isConnected ? (
                        <button
                          onClick={() => handleClaimReward(reward)}
                          disabled={isClaimingRewards}
                          className="px-4 py-2 bg-liquidity-600 text-white rounded-md hover:bg-liquidity-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors font-medium"
                        >
                          {isClaimingRewards ? "Claiming..." : "Claim"}
                        </button>
                      ) : (
                        <div className="flex items-center text-gray-500 text-sm">
                          <WalletIcon className="w-4 h-4 mr-1" />
                          Connect wallet
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Recent Claimed Rewards */}
      {claimedRewards.length > 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200">
          <div className="p-6 border-b border-gray-200">
            <h3 className="text-lg font-semibold text-gray-900">
              Recent Claims ({Math.min(claimedRewards.length, 5)})
            </h3>
          </div>
          <div className="divide-y divide-gray-200">
            {claimedRewards
              .sort(
                (a, b) =>
                  new Date(b.claimedAt!).getTime() -
                  new Date(a.claimedAt!).getTime()
              )
              .slice(0, 5)
              .map((reward) => {
                const pool = getPoolData(reward.poolId);
                if (!pool) return null;

                return (
                  <div key={reward.id} className="p-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                          <CheckCircleIcon className="h-6 w-6 text-green-600" />
                        </div>
                        <div>
                          <h4 className="font-medium text-gray-900">
                            {formatAssetPair(
                              pool.assetPair.assetACode,
                              pool.assetPair.assetBCode
                            )}{" "}
                            Pool Reward
                          </h4>
                          <div className="flex items-center gap-4 text-sm text-gray-500 mt-1">
                            <div className="flex items-center gap-1">
                              <CalendarIcon className="h-4 w-4" />
                              Claimed {formatTimeAgo(reward.claimedAt!)}
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="w-2 h-2 bg-green-500 rounded-full"></span>
                              {reward.assetCode}
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-semibold text-gray-900">
                          {formatCurrency(reward.amount)}
                        </p>
                        <p className="text-sm text-green-600 font-medium">
                          Claimed
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* Empty State */}
      {rewards.length === 0 && (
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-12">
          <div className="text-center">
            <ClockIcon className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-gray-900 mb-2">
              No rewards yet
            </h3>
            <p className="text-gray-500 mb-6">
              Start providing liquidity to earn rewards from the adaptive
              incentive engine.
            </p>
            <button className="px-6 py-3 bg-stellar-600 text-white rounded-md hover:bg-stellar-700 transition-colors font-medium">
              Browse Pools
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default RewardDisplay;
