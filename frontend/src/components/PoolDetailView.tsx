import React from "react";
import { ArrowLeftIcon, TrendingUpIcon, InfoIcon } from "lucide-react";
import { PoolData, PoolHealthBreakdown } from "../types";
import {
  formatCurrency,
  formatPercentage,
  formatAssetPair,
  formatTimeAgo,
  getHealthScoreColor,
  getHealthScoreLabel,
} from "../utils/format";
import HealthMetricsChart from "./HealthMetricsChart";

interface PoolDetailViewProps {
  pool: PoolData;
  healthBreakdown: PoolHealthBreakdown;
  onBack: () => void;
  onAddLiquidity: (poolId: string) => void;
  loading?: boolean;
}

const PoolDetailView: React.FC<PoolDetailViewProps> = ({
  pool,
  healthBreakdown,
  onBack,
  onAddLiquidity,
  loading = false,
}) => {
  if (loading) {
    return (
      <div className="space-y-6">
        <div className="animate-pulse">
          <div className="h-8 bg-gray-200 rounded w-1/3 mb-4"></div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-32 bg-gray-100 rounded-lg"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  const healthMetrics = [
    {
      label: "Liquidity Score",
      value: healthBreakdown.liquidityScore,
      weight: healthBreakdown.weights.liquidity,
      color: "bg-blue-500",
      description: "Pool depth and available liquidity",
    },
    {
      label: "Volume Score",
      value: healthBreakdown.volumeScore,
      weight: healthBreakdown.weights.volume,
      color: "bg-green-500",
      description: "24-hour trading activity",
    },
    {
      label: "Stability Score",
      value: healthBreakdown.stabilityScore,
      weight: healthBreakdown.weights.stability,
      color: "bg-yellow-500",
      description: "Price volatility and consistency",
    },
    {
      label: "Efficiency Score",
      value: healthBreakdown.efficiencyScore,
      weight: healthBreakdown.weights.efficiency,
      color: "bg-purple-500",
      description: "Slippage and trading efficiency",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <button
            onClick={onBack}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeftIcon className="h-5 w-5 text-gray-600" />
          </button>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">
              {formatAssetPair(
                pool.assetPair.assetACode,
                pool.assetPair.assetBCode
              )}{" "}
              Pool
            </h2>
            <p className="text-sm text-gray-500">
              Last updated {formatTimeAgo(pool.lastUpdate)}
            </p>
          </div>
        </div>
        <button
          onClick={() => onAddLiquidity(pool.id)}
          className="px-6 py-3 bg-stellar-600 text-white font-medium rounded-lg hover:bg-stellar-700 transition-colors flex items-center gap-2"
          disabled={!pool.active}
        >
          <TrendingUpIcon className="h-4 w-4" />
          Add Liquidity
        </button>
      </div>

      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Current APY</p>
              <p className="text-2xl font-bold text-liquidity-600">
                {formatPercentage(pool.currentAPY)}
              </p>
            </div>
            <TrendingUpIcon className="h-8 w-8 text-liquidity-500" />
          </div>
          <p className="text-xs text-gray-500 mt-2">
            Base rate: {formatPercentage(pool.baseRate)}
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">
                Total Liquidity
              </p>
              <p className="text-2xl font-bold text-gray-900">
                {formatCurrency(pool.liquidityDepth)}
              </p>
            </div>
            <div className="h-8 w-8 bg-stellar-100 rounded-full flex items-center justify-center">
              <span className="text-stellar-600 font-semibold text-sm">L</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">Available for trading</p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">24h Volume</p>
              <p className="text-2xl font-bold text-gray-900">
                {formatCurrency(pool.volume24h)}
              </p>
            </div>
            <TrendingUpIcon className="h-8 w-8 text-green-500" />
          </div>
          <p className="text-xs text-gray-500 mt-2">Trading activity</p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-gray-600">Health Score</p>
              <p
                className={`text-2xl font-bold ${getHealthScoreColor(
                  pool.healthScore
                )}`}
              >
                {(pool.healthScore / 100).toFixed(1)}/100
              </p>
            </div>
            <div className="h-8 w-8 bg-gray-100 rounded-full flex items-center justify-center">
              <span className="text-gray-600 font-semibold text-sm">H</span>
            </div>
          </div>
          <p className="text-xs text-gray-500 mt-2">
            {getHealthScoreLabel(pool.healthScore)}
          </p>
        </div>
      </div>

      {/* Health Metrics Breakdown */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center gap-2 mb-6">
          <h3 className="text-lg font-semibold text-gray-900">
            Health Metrics Breakdown
          </h3>
          <InfoIcon className="h-4 w-4 text-gray-400" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Metrics List */}
          <div className="space-y-4">
            {healthMetrics.map((metric, index) => (
              <div
                key={index}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center gap-3">
                  <div className={`w-3 h-3 rounded-full ${metric.color}`}></div>
                  <div>
                    <p className="text-sm font-medium text-gray-900">
                      {metric.label}
                    </p>
                    <p className="text-xs text-gray-500">
                      {metric.description}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold text-gray-900">
                    {metric.value.toFixed(1)}/100
                  </p>
                  <p className="text-xs text-gray-500">
                    Weight: {formatPercentage(metric.weight)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Visual Chart */}
          <div className="flex items-center justify-center">
            <HealthMetricsChart healthBreakdown={healthBreakdown} />
          </div>
        </div>

        {/* Overall Score Calculation */}
        <div className="mt-6 p-4 bg-stellar-50 rounded-lg">
          <h4 className="text-sm font-semibold text-stellar-900 mb-2">
            Score Calculation
          </h4>
          <div className="text-sm text-stellar-700 space-y-1">
            <p>
              Overall Score = (Liquidity ×{" "}
              {formatPercentage(healthBreakdown.weights.liquidity)}) + (Volume ×{" "}
              {formatPercentage(healthBreakdown.weights.volume)}) + (Stability ×{" "}
              {formatPercentage(healthBreakdown.weights.stability)}) +
              (Efficiency ×{" "}
              {formatPercentage(healthBreakdown.weights.efficiency)})
            </p>
            <p className="font-medium">
              = {healthBreakdown.overallScore.toFixed(1)}/100
            </p>
          </div>
        </div>
      </div>

      {/* Pool Configuration */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Pool Configuration
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <p className="text-sm font-medium text-gray-600">
              Corridor Importance
            </p>
            <div className="flex items-center gap-2 mt-1">
              <div
                className="flex-shrink-0 w-3 h-3 rounded-full"
                style={{
                  backgroundColor: `hsl(${
                    pool.corridorImportance * 36
                  }, 70%, 50%)`,
                }}
              ></div>
              <span className="text-lg font-semibold text-gray-900">
                {pool.corridorImportance}/10
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Payment corridor priority level
            </p>
          </div>

          <div>
            <p className="text-sm font-medium text-gray-600">
              Base Reward Rate
            </p>
            <p className="text-lg font-semibold text-gray-900 mt-1">
              {formatPercentage(pool.baseRate)}
            </p>
            <p className="text-xs text-gray-500 mt-1">
              Before multipliers and bonuses
            </p>
          </div>

          <div>
            <p className="text-sm font-medium text-gray-600">Pool Status</p>
            <div className="flex items-center gap-2 mt-1">
              <span
                className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                  pool.active
                    ? "bg-green-100 text-green-800"
                    : "bg-red-100 text-red-800"
                }`}
              >
                {pool.active ? "Active" : "Inactive"}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">
              Current operational status
            </p>
          </div>
        </div>
      </div>

      {/* User Position (if exists) */}
      {pool.userPosition && (
        <div className="bg-liquidity-50 rounded-lg border border-liquidity-200 p-6">
          <h3 className="text-lg font-semibold text-liquidity-900 mb-4">
            Your Position
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div>
              <p className="text-sm font-medium text-liquidity-700">
                Position Size
              </p>
              <p className="text-xl font-bold text-liquidity-900 mt-1">
                {formatCurrency(pool.userPosition.amount)}
              </p>
              <p className="text-xs text-liquidity-600 mt-1">
                Since {formatTimeAgo(pool.userPosition.entryTime)}
              </p>
            </div>

            <div>
              <p className="text-sm font-medium text-liquidity-700">
                Accumulated Rewards
              </p>
              <p className="text-xl font-bold text-liquidity-900 mt-1">
                {formatCurrency(pool.userPosition.accumulatedRewards)}
              </p>
              <p className="text-xs text-liquidity-600 mt-1">
                Last claimed {formatTimeAgo(pool.userPosition.lastClaim)}
              </p>
            </div>

            <div>
              <p className="text-sm font-medium text-liquidity-700">
                Estimated APY
              </p>
              <p className="text-xl font-bold text-liquidity-900 mt-1">
                {formatPercentage(pool.userPosition.estimatedAPY)}
              </p>
              <p className="text-xs text-liquidity-600 mt-1">
                Based on current metrics
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PoolDetailView;
