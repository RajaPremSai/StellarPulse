import React, { useState } from "react";
import {
  TrendingUpIcon,
  ClockIcon,
  DollarSignIcon,
  InfoIcon,
} from "lucide-react";
import { UserPosition, PoolData } from "../types";
import {
  formatCurrency,
  formatPercentage,
  formatTimeAgo,
  formatAssetPair,
} from "../utils/format";

interface UserPositionsProps {
  positions: UserPosition[];
  pools: PoolData[];
  onPoolSelect: (poolId: string) => void;
  onClaimRewards: (positionId: string) => void;
  loading?: boolean;
}

const UserPositions: React.FC<UserPositionsProps> = ({
  positions,
  pools,
  onPoolSelect,
  onClaimRewards,
  loading = false,
}) => {
  const [selectedTab, setSelectedTab] = useState<"active" | "rewards">(
    "active"
  );

  const getPoolData = (poolId: string) => {
    return pools.find((pool) => pool.id === poolId);
  };

  const totalPositionValue = positions.reduce(
    (sum, pos) => sum + pos.amount,
    0
  );
  const totalRewards = positions.reduce(
    (sum, pos) => sum + pos.accumulatedRewards,
    0
  );
  const averageAPY =
    positions.length > 0
      ? positions.reduce((sum, pos) => sum + pos.estimatedAPY, 0) /
        positions.length
      : 0;

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/3"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-20 bg-gray-100 rounded"></div>
            ))}
          </div>
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="h-16 bg-gray-100 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (positions.length === 0) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Your Positions
        </h3>
        <div className="text-center py-8">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <DollarSignIcon className="h-8 w-8 text-gray-400" />
          </div>
          <h4 className="text-lg font-medium text-gray-900 mb-2">
            No positions yet
          </h4>
          <p className="text-gray-500 mb-4">
            Start providing liquidity to earn rewards from the adaptive
            incentive engine.
          </p>
          <button className="px-4 py-2 bg-stellar-600 text-white rounded-md hover:bg-stellar-700 transition-colors">
            Browse Pools
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      {/* Header with Summary */}
      <div className="p-6 border-b border-gray-200">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Your Positions
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-stellar-50 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-1">
              <DollarSignIcon className="h-4 w-4 text-stellar-600" />
              <span className="text-sm font-medium text-stellar-700">
                Total Value
              </span>
            </div>
            <p className="text-xl font-bold text-stellar-900">
              {formatCurrency(totalPositionValue)}
            </p>
            <p className="text-xs text-stellar-600">
              Across {positions.length} pool{positions.length !== 1 ? "s" : ""}
            </p>
          </div>

          <div className="bg-liquidity-50 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-1">
              <TrendingUpIcon className="h-4 w-4 text-liquidity-600" />
              <span className="text-sm font-medium text-liquidity-700">
                Total Rewards
              </span>
            </div>
            <p className="text-xl font-bold text-liquidity-900">
              {formatCurrency(totalRewards)}
            </p>
            <p className="text-xs text-liquidity-600">Available to claim</p>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-1">
              <InfoIcon className="h-4 w-4 text-gray-600" />
              <span className="text-sm font-medium text-gray-700">Avg APY</span>
            </div>
            <p className="text-xl font-bold text-gray-900">
              {formatPercentage(averageAPY)}
            </p>
            <p className="text-xs text-gray-600">Weighted average</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="flex space-x-8 px-6">
          <button
            onClick={() => setSelectedTab("active")}
            className={`py-4 px-1 border-b-2 font-medium text-sm ${
              selectedTab === "active"
                ? "border-stellar-500 text-stellar-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Active Positions ({positions.length})
          </button>
          <button
            onClick={() => setSelectedTab("rewards")}
            className={`py-4 px-1 border-b-2 font-medium text-sm ${
              selectedTab === "rewards"
                ? "border-stellar-500 text-stellar-600"
                : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
            }`}
          >
            Rewards ({positions.filter((p) => p.accumulatedRewards > 0).length})
          </button>
        </nav>
      </div>

      {/* Content */}
      <div className="p-6">
        {selectedTab === "active" && (
          <div className="space-y-4">
            {positions.map((position) => {
              const pool = getPoolData(position.poolId);
              if (!pool) return null;

              return (
                <div
                  key={position.id}
                  className="border border-gray-200 rounded-lg p-4 hover:border-stellar-300 transition-colors cursor-pointer"
                  onClick={() => onPoolSelect(position.poolId)}
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-stellar-100 rounded-full flex items-center justify-center">
                        <span className="text-stellar-700 font-semibold text-sm">
                          {pool.assetPair.assetACode.charAt(0)}
                          {pool.assetPair.assetBCode.charAt(0)}
                        </span>
                      </div>
                      <div>
                        <h4 className="font-medium text-gray-900">
                          {formatAssetPair(
                            pool.assetPair.assetACode,
                            pool.assetPair.assetBCode
                          )}
                        </h4>
                        <p className="text-sm text-gray-500">
                          Position since {formatTimeAgo(position.entryTime)}
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold text-gray-900">
                        {formatCurrency(position.amount)}
                      </p>
                      <p className="text-sm text-liquidity-600">
                        {formatPercentage(position.estimatedAPY)} APY
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                    <div>
                      <p className="text-gray-500">Time Score</p>
                      <p className="font-medium text-gray-900">
                        {position.timeWeightedScore.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Pool Health</p>
                      <p className="font-medium text-gray-900">
                        {(pool.healthScore / 100).toFixed(1)}/100
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Rewards</p>
                      <p className="font-medium text-liquidity-600">
                        {formatCurrency(position.accumulatedRewards)}
                      </p>
                    </div>
                    <div>
                      <p className="text-gray-500">Last Claim</p>
                      <p className="font-medium text-gray-900">
                        {formatTimeAgo(position.lastClaim)}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {selectedTab === "rewards" && (
          <div className="space-y-4">
            {positions
              .filter((position) => position.accumulatedRewards > 0)
              .map((position) => {
                const pool = getPoolData(position.poolId);
                if (!pool) return null;

                return (
                  <div
                    key={position.id}
                    className="border border-gray-200 rounded-lg p-4"
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-liquidity-100 rounded-full flex items-center justify-center">
                          <DollarSignIcon className="h-5 w-5 text-liquidity-600" />
                        </div>
                        <div>
                          <h4 className="font-medium text-gray-900">
                            {formatAssetPair(
                              pool.assetPair.assetACode,
                              pool.assetPair.assetBCode
                            )}{" "}
                            Rewards
                          </h4>
                          <p className="text-sm text-gray-500">
                            Earned from {formatCurrency(position.amount)}{" "}
                            position
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="text-right">
                          <p className="font-semibold text-liquidity-900">
                            {formatCurrency(position.accumulatedRewards)}
                          </p>
                          <p className="text-sm text-gray-500">
                            Available to claim
                          </p>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onClaimRewards(position.id);
                          }}
                          className="px-4 py-2 bg-liquidity-600 text-white rounded-md hover:bg-liquidity-700 transition-colors text-sm font-medium"
                        >
                          Claim
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}

            {positions.filter((p) => p.accumulatedRewards > 0).length === 0 && (
              <div className="text-center py-8">
                <ClockIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <h4 className="text-lg font-medium text-gray-900 mb-2">
                  No rewards yet
                </h4>
                <p className="text-gray-500">
                  Rewards accumulate over time based on your liquidity provision
                  and pool health.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default UserPositions;
