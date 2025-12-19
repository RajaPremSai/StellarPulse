import React, { useState, useEffect, useCallback } from "react";
import {
  CalculatorIcon,
  TrendingUpIcon,
  InfoIcon,
  RefreshCwIcon,
  BarChart3Icon,
} from "lucide-react";
import { formatPercentage, formatCurrency } from "../utils/format";

interface APYScenario {
  name: string;
  description: string;
  parameters: {
    baseRate: number;
    corridorMultiplier: number;
    healthMultiplier: number;
    timeBonus: number;
    stabilityBonus: number;
  };
  results: {
    apy: number;
    apyDisplay: string;
    dailyRewards: number;
    monthlyRewards: number;
    totalRewards: number;
    projectedValue: number;
  };
}

interface SensitivityPoint {
  healthScore?: number;
  healthDisplay?: string;
  months?: number;
  days?: number;
  timeBonus?: number;
  stabilityBonus?: number;
  apy: number;
  apyDisplay: string;
}

interface APYCalculatorResponse {
  inputParameters: {
    poolId: string;
    amount: number;
    durationDays: number;
    assetPair: string;
  };
  scenarios: APYScenario[];
  sensitivityAnalysis: {
    healthScoreImpact: SensitivityPoint[];
    durationImpact: SensitivityPoint[];
  };
  recommendations: {
    optimalDuration: string;
    healthOptimization: string;
    riskFactors: string[];
  };
}

interface APYCalculatorProps {
  poolId: string;
  initialAmount?: number;
  onAPYChange?: (apy: number) => void;
}

const APYCalculator: React.FC<APYCalculatorProps> = ({
  poolId,
  initialAmount = 1000,
  onAPYChange,
}) => {
  const [amount, setAmount] = useState(initialAmount);
  const [durationDays, setDurationDays] = useState(30);
  const [healthScore, setHealthScore] = useState<number | undefined>(undefined);
  const [corridorWeight, setCorridorWeight] = useState<number | undefined>(
    undefined
  );
  const [data, setData] = useState<APYCalculatorResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"scenarios" | "sensitivity">(
    "scenarios"
  );

  const fetchCalculation = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const params = new URLSearchParams({
        poolId,
        amount: amount.toString(),
        durationDays: durationDays.toString(),
      });

      if (healthScore !== undefined) {
        params.append("healthScore", healthScore.toString());
      }

      if (corridorWeight !== undefined) {
        params.append("corridorWeight", corridorWeight.toString());
      }

      const response = await fetch(
        `/api/v1/explanations/apy-calculator?${params}`
      );

      if (!response.ok) {
        throw new Error("Failed to fetch APY calculation");
      }

      const result: APYCalculatorResponse = await response.json();
      setData(result);

      // Notify parent of current conditions APY
      if (onAPYChange && result.scenarios.length > 0) {
        onAPYChange(result.scenarios[0].results.apy * 100);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [poolId, amount, durationDays, healthScore, corridorWeight, onAPYChange]);

  useEffect(() => {
    fetchCalculation();
  }, [fetchCalculation]);

  const handleAmountChange = (value: string) => {
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue > 0) {
      setAmount(numValue);
    }
  };

  const handleDurationChange = (value: string) => {
    const numValue = parseInt(value);
    if (!isNaN(numValue) && numValue > 0 && numValue <= 365) {
      setDurationDays(numValue);
    }
  };

  const handleHealthScoreChange = (value: string) => {
    if (value === "") {
      setHealthScore(undefined);
    } else {
      const numValue = parseInt(value);
      if (!isNaN(numValue) && numValue >= 0 && numValue <= 10000) {
        setHealthScore(numValue);
      }
    }
  };

  const handleCorridorWeightChange = (value: string) => {
    if (value === "") {
      setCorridorWeight(undefined);
    } else {
      const numValue = parseInt(value);
      if (!isNaN(numValue) && numValue >= 1 && numValue <= 10) {
        setCorridorWeight(numValue);
      }
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <CalculatorIcon className="h-6 w-6 text-stellar-600" />
          <h3 className="text-lg font-semibold text-gray-900">
            Real-Time APY Calculator
          </h3>
        </div>
        <p className="text-sm text-gray-600 mt-2">
          Adjust parameters to see how they affect your potential rewards
        </p>
      </div>

      <div className="p-6">
        {/* Input Controls */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Liquidity Amount
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-500">
                $
              </span>
              <input
                type="number"
                value={amount}
                onChange={(e) => handleAmountChange(e.target.value)}
                className="w-full pl-8 pr-3 py-2 border border-gray-300 rounded-md focus:ring-stellar-500 focus:border-stellar-500"
                min="1"
                step="100"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Duration (Days)
            </label>
            <input
              type="number"
              value={durationDays}
              onChange={(e) => handleDurationChange(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-stellar-500 focus:border-stellar-500"
              min="1"
              max="365"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Health Score (Optional)
            </label>
            <input
              type="number"
              value={healthScore || ""}
              onChange={(e) => handleHealthScoreChange(e.target.value)}
              placeholder="Auto-detect"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-stellar-500 focus:border-stellar-500"
              min="0"
              max="10000"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Corridor Weight (Optional)
            </label>
            <input
              type="number"
              value={corridorWeight || ""}
              onChange={(e) => handleCorridorWeightChange(e.target.value)}
              placeholder="Auto-detect"
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-stellar-500 focus:border-stellar-500"
              min="1"
              max="10"
            />
          </div>
        </div>

        <div className="flex items-center gap-4 mb-6">
          <button
            onClick={fetchCalculation}
            disabled={loading}
            className="flex items-center gap-2 px-4 py-2 bg-stellar-600 text-white rounded-md hover:bg-stellar-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <RefreshCwIcon
              className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
            />
            {loading ? "Calculating..." : "Recalculate"}
          </button>

          <div className="flex border border-gray-300 rounded-md">
            <button
              onClick={() => setActiveTab("scenarios")}
              className={`px-4 py-2 text-sm font-medium ${
                activeTab === "scenarios"
                  ? "bg-stellar-600 text-white"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              } rounded-l-md transition-colors`}
            >
              Scenarios
            </button>
            <button
              onClick={() => setActiveTab("sensitivity")}
              className={`px-4 py-2 text-sm font-medium ${
                activeTab === "sensitivity"
                  ? "bg-stellar-600 text-white"
                  : "bg-white text-gray-700 hover:bg-gray-50"
              } rounded-r-md transition-colors`}
            >
              Sensitivity Analysis
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-red-700">Error: {error}</p>
          </div>
        )}

        {loading && (
          <div className="space-y-4">
            <div className="animate-pulse">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-32 bg-gray-100 rounded-lg"></div>
                ))}
              </div>
            </div>
          </div>
        )}

        {data && !loading && (
          <>
            {activeTab === "scenarios" && (
              <div className="space-y-6">
                {/* APY Scenarios */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {data.scenarios.map((scenario, index) => (
                    <div
                      key={index}
                      className={`p-6 rounded-lg border-2 ${
                        index === 0
                          ? "border-stellar-300 bg-stellar-50"
                          : index === 1
                          ? "border-green-300 bg-green-50"
                          : "border-yellow-300 bg-yellow-50"
                      }`}
                    >
                      <div className="flex items-center gap-2 mb-3">
                        <TrendingUpIcon
                          className={`h-5 w-5 ${
                            index === 0
                              ? "text-stellar-600"
                              : index === 1
                              ? "text-green-600"
                              : "text-yellow-600"
                          }`}
                        />
                        <h4 className="font-semibold text-gray-900">
                          {scenario.name}
                        </h4>
                      </div>
                      <p className="text-sm text-gray-600 mb-4">
                        {scenario.description}
                      </p>

                      <div className="space-y-3">
                        <div>
                          <p className="text-2xl font-bold text-gray-900">
                            {scenario.results.apyDisplay}
                          </p>
                          <p className="text-sm text-gray-600">
                            Annual Percentage Yield
                          </p>
                        </div>

                        <div className="space-y-1 text-sm">
                          <div className="flex justify-between">
                            <span className="text-gray-600">Daily:</span>
                            <span className="font-medium">
                              {formatCurrency(scenario.results.dailyRewards)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">Monthly:</span>
                            <span className="font-medium">
                              {formatCurrency(scenario.results.monthlyRewards)}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-gray-600">Total Value:</span>
                            <span className="font-medium">
                              {formatCurrency(scenario.results.projectedValue)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Recommendations */}
                <div className="bg-blue-50 rounded-lg p-6 border border-blue-200">
                  <div className="flex items-center gap-2 mb-4">
                    <InfoIcon className="h-5 w-5 text-blue-600" />
                    <h4 className="font-semibold text-blue-900">
                      Recommendations
                    </h4>
                  </div>
                  <div className="space-y-3 text-sm">
                    <div>
                      <span className="font-medium text-blue-900">
                        Optimal Duration:
                      </span>
                      <span className="ml-2 text-blue-700">
                        {data.recommendations.optimalDuration}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-blue-900">
                        Health Optimization:
                      </span>
                      <span className="ml-2 text-blue-700">
                        {data.recommendations.healthOptimization}
                      </span>
                    </div>
                    <div>
                      <span className="font-medium text-blue-900">
                        Risk Factors:
                      </span>
                      <ul className="ml-2 mt-1 space-y-1">
                        {data.recommendations.riskFactors.map((risk, index) => (
                          <li key={index} className="text-blue-700">
                            • {risk}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "sensitivity" && (
              <div className="space-y-6">
                {/* Health Score Impact */}
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <BarChart3Icon className="h-5 w-5 text-gray-600" />
                    <h4 className="font-semibold text-gray-900">
                      Health Score Impact on APY
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    {data.sensitivityAnalysis.healthScoreImpact.map(
                      (point, index) => (
                        <div
                          key={index}
                          className="p-3 bg-gray-50 rounded-lg text-center"
                        >
                          <p className="text-sm font-medium text-gray-900">
                            {point.healthDisplay}
                          </p>
                          <p className="text-lg font-bold text-stellar-600">
                            {point.apyDisplay}
                          </p>
                        </div>
                      )
                    )}
                  </div>
                </div>

                {/* Duration Impact */}
                <div>
                  <div className="flex items-center gap-2 mb-4">
                    <BarChart3Icon className="h-5 w-5 text-gray-600" />
                    <h4 className="font-semibold text-gray-900">
                      Duration Impact on APY
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                    {data.sensitivityAnalysis.durationImpact
                      .slice(0, 12)
                      .map((point, index) => (
                        <div
                          key={index}
                          className="p-3 bg-gray-50 rounded-lg text-center"
                        >
                          <p className="text-sm font-medium text-gray-900">
                            {point.months} month{point.months !== 1 ? "s" : ""}
                          </p>
                          <p className="text-lg font-bold text-stellar-600">
                            {point.apyDisplay}
                          </p>
                          {point.timeBonus && point.timeBonus > 0 && (
                            <p className="text-xs text-green-600">
                              +{formatPercentage(point.timeBonus, 1)} time
                            </p>
                          )}
                          {point.stabilityBonus && point.stabilityBonus > 0 && (
                            <p className="text-xs text-blue-600">
                              +{formatPercentage(point.stabilityBonus, 0)}{" "}
                              stability
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default APYCalculator;
