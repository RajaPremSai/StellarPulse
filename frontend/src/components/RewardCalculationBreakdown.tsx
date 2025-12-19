import React, { useState, useEffect } from "react";
import {
  InfoIcon,
  TrendingUpIcon,
  ClockIcon,
  ShieldIcon,
  AlertTriangleIcon,
  HelpCircleIcon,
} from "lucide-react";
import { formatPercentage, formatCurrency } from "../utils/format";

interface RewardCalculationStep {
  description: string;
  value: number;
  displayValue: string;
  formula: string;
  reasoning: string;
}

interface RewardCalculationBreakdownProps {
  poolId: string;
  amount?: number;
  userAddress?: string;
  onCalculationUpdate?: (apy: number) => void;
}

interface CalculationResponse {
  calculation: {
    inputParameters: {
      liquidityAmount: number;
      poolId: string;
      assetPair: string;
      calculationTime: string;
    };
    step1_baseRate: RewardCalculationStep;
    step2_corridorMultiplier: RewardCalculationStep & {
      corridorWeight: number;
      multiplier: number;
    };
    step3_healthMultiplier: RewardCalculationStep & {
      healthScore: number;
      normalizedScore: number;
      multiplier: number;
      healthBreakdown: {
        liquidityScore: number;
        volumeScore: number;
        stabilityScore: number;
        efficiencyScore: number;
        weights: {
          liquidity: number;
          volume: number;
          stability: number;
          efficiency: number;
        };
      };
    };
    step4_timeBonus: RewardCalculationStep & {
      daysActive: number;
      dailyIncrease: number;
      maxBonus: number;
      calculatedBonus: number;
      multiplier: number;
    };
    step5_stabilityBonus: RewardCalculationStep & {
      threshold: number;
      bonus: number;
      qualifies: boolean;
      multiplier: number;
    };
    finalCalculation: {
      formula: string;
      components: {
        baseRate: number;
        corridorMultiplier: number;
        healthMultiplier: number;
        timeMultiplier: number;
        stabilityMultiplier: number;
      };
      result: {
        annualPercentageYield: number;
        displayValue: string;
        estimatedDailyRewards: number;
        estimatedMonthlyRewards: number;
        estimatedAnnualRewards: number;
      };
    };
  };
  penaltyInfo: {
    earlyWithdrawal: {
      threshold: string;
      penalty: string;
      description: string;
    };
    mercenaryLiquidity: {
      threshold: string;
      penalty: string;
      description: string;
    };
  };
}

const RewardCalculationBreakdown: React.FC<RewardCalculationBreakdownProps> = ({
  poolId,
  amount = 1000,
  userAddress,
  onCalculationUpdate,
}) => {
  const [calculation, setCalculation] = useState<CalculationResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedStep, setExpandedStep] = useState<string | null>(null);

  useEffect(() => {
    const fetchCalculation = async () => {
      try {
        setLoading(true);
        setError(null);

        const params = new URLSearchParams({
          amount: amount.toString(),
        });

        if (userAddress) {
          params.append("userAddress", userAddress);
        }

        const response = await fetch(
          `/api/v1/explanations/reward-calculation/${poolId}?${params}`
        );

        if (!response.ok) {
          throw new Error("Failed to fetch reward calculation");
        }

        const data: CalculationResponse = await response.json();
        setCalculation(data);

        // Notify parent component of APY update
        if (onCalculationUpdate) {
          onCalculationUpdate(
            data.calculation.finalCalculation.result.annualPercentageYield * 100
          );
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    };

    fetchCalculation();
  }, [poolId, amount, userAddress, onCalculationUpdate]);

  const toggleStep = (stepId: string) => {
    setExpandedStep(expandedStep === stepId ? null : stepId);
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/3"></div>
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="h-16 bg-gray-100 rounded"></div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center gap-3 text-red-600">
          <AlertTriangleIcon className="h-5 w-5" />
          <span>Error loading calculation: {error}</span>
        </div>
      </div>
    );
  }

  if (!calculation) {
    return null;
  }

  const steps = [
    {
      id: "base-rate",
      title: "Base Reward Rate",
      icon: TrendingUpIcon,
      color: "bg-blue-500",
      data: calculation.calculation.step1_baseRate,
    },
    {
      id: "corridor-multiplier",
      title: "Corridor Importance",
      icon: ShieldIcon,
      color: "bg-purple-500",
      data: calculation.calculation.step2_corridorMultiplier,
    },
    {
      id: "health-multiplier",
      title: "Pool Health Score",
      icon: InfoIcon,
      color: "bg-green-500",
      data: calculation.calculation.step3_healthMultiplier,
    },
    {
      id: "time-bonus",
      title: "Time-Weighted Bonus",
      icon: ClockIcon,
      color: "bg-yellow-500",
      data: calculation.calculation.step4_timeBonus,
    },
    {
      id: "stability-bonus",
      title: "Stability Bonus",
      icon: ShieldIcon,
      color: "bg-indigo-500",
      data: calculation.calculation.step5_stabilityBonus,
    },
  ];

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <InfoIcon className="h-6 w-6 text-stellar-600" />
          <h3 className="text-lg font-semibold text-gray-900">
            Reward Rate Calculation Breakdown
          </h3>
        </div>
        <p className="text-sm text-gray-600 mt-2">
          Detailed explanation of how your APY is calculated step by step
        </p>
      </div>

      <div className="p-6 space-y-4">
        {/* Input Parameters */}
        <div className="bg-gray-50 rounded-lg p-4">
          <h4 className="font-medium text-gray-900 mb-2">Input Parameters</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <span className="text-gray-600">Pool:</span>
              <p className="font-medium">
                {calculation.calculation.inputParameters.assetPair}
              </p>
            </div>
            <div>
              <span className="text-gray-600">Amount:</span>
              <p className="font-medium">
                {formatCurrency(
                  calculation.calculation.inputParameters.liquidityAmount
                )}
              </p>
            </div>
            <div>
              <span className="text-gray-600">User:</span>
              <p className="font-medium">
                {userAddress ? "Connected" : "Anonymous"}
              </p>
            </div>
            <div>
              <span className="text-gray-600">Calculated:</span>
              <p className="font-medium">
                {new Date(
                  calculation.calculation.inputParameters.calculationTime
                ).toLocaleTimeString()}
              </p>
            </div>
          </div>
        </div>

        {/* Calculation Steps */}
        <div className="space-y-3">
          {steps.map((step, index) => (
            <div
              key={step.id}
              className="border border-gray-200 rounded-lg overflow-hidden"
            >
              <button
                onClick={() => toggleStep(step.id)}
                className="w-full p-4 flex items-center justify-between hover:bg-gray-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div
                    className={`w-8 h-8 ${step.color} rounded-full flex items-center justify-center`}
                  >
                    <step.icon className="h-4 w-4 text-white" />
                  </div>
                  <div className="text-left">
                    <h4 className="font-medium text-gray-900">
                      {index + 1}. {step.title}
                    </h4>
                    <p className="text-sm text-gray-600">
                      {step.data.description}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-lg font-semibold text-gray-900">
                    {step.data.displayValue}
                  </span>
                  <HelpCircleIcon className="h-4 w-4 text-gray-400" />
                </div>
              </button>

              {expandedStep === step.id && (
                <div className="border-t border-gray-200 p-4 bg-gray-50">
                  <div className="space-y-3">
                    <div>
                      <h5 className="font-medium text-gray-900 mb-1">
                        Formula
                      </h5>
                      <code className="text-sm bg-white px-2 py-1 rounded border">
                        {step.data.formula}
                      </code>
                    </div>
                    <div>
                      <h5 className="font-medium text-gray-900 mb-1">
                        Explanation
                      </h5>
                      <p className="text-sm text-gray-700">
                        {step.data.reasoning}
                      </p>
                    </div>

                    {/* Special handling for health multiplier breakdown */}
                    {step.id === "health-multiplier" &&
                      "healthBreakdown" in step.data && (
                        <div>
                          <h5 className="font-medium text-gray-900 mb-2">
                            Health Score Components
                          </h5>
                          <div className="grid grid-cols-2 gap-3">
                            <div className="text-sm">
                              <span className="text-gray-600">
                                Liquidity (
                                {formatPercentage(
                                  (step.data as any).healthBreakdown.weights
                                    .liquidity * 100,
                                  0
                                )}
                                ):
                              </span>
                              <span className="ml-2 font-medium">
                                {
                                  (step.data as any).healthBreakdown
                                    .liquidityScore
                                }
                                /100
                              </span>
                            </div>
                            <div className="text-sm">
                              <span className="text-gray-600">
                                Volume (
                                {formatPercentage(
                                  (step.data as any).healthBreakdown.weights
                                    .volume * 100,
                                  0
                                )}
                                ):
                              </span>
                              <span className="ml-2 font-medium">
                                {(step.data as any).healthBreakdown.volumeScore}
                                /100
                              </span>
                            </div>
                            <div className="text-sm">
                              <span className="text-gray-600">
                                Stability (
                                {formatPercentage(
                                  (step.data as any).healthBreakdown.weights
                                    .stability * 100,
                                  0
                                )}
                                ):
                              </span>
                              <span className="ml-2 font-medium">
                                {
                                  (step.data as any).healthBreakdown
                                    .stabilityScore
                                }
                                /100
                              </span>
                            </div>
                            <div className="text-sm">
                              <span className="text-gray-600">
                                Efficiency (
                                {formatPercentage(
                                  (step.data as any).healthBreakdown.weights
                                    .efficiency * 100,
                                  0
                                )}
                                ):
                              </span>
                              <span className="ml-2 font-medium">
                                {
                                  (step.data as any).healthBreakdown
                                    .efficiencyScore
                                }
                                /100
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Final Result */}
        <div className="bg-stellar-50 rounded-lg p-6 border border-stellar-200">
          <h4 className="font-semibold text-stellar-900 mb-4">
            Final Calculation
          </h4>

          <div className="mb-4">
            <code className="text-sm bg-white px-3 py-2 rounded border block">
              {calculation.calculation.finalCalculation.formula}
            </code>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h5 className="font-medium text-stellar-900 mb-2">
                Annual Percentage Yield
              </h5>
              <p className="text-3xl font-bold text-stellar-900">
                {calculation.calculation.finalCalculation.result.displayValue}
              </p>
            </div>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <span className="text-stellar-700">Daily rewards:</span>
                <span className="font-medium">
                  {formatCurrency(
                    calculation.calculation.finalCalculation.result
                      .estimatedDailyRewards
                  )}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-stellar-700">Monthly rewards:</span>
                <span className="font-medium">
                  {formatCurrency(
                    calculation.calculation.finalCalculation.result
                      .estimatedMonthlyRewards
                  )}
                </span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-stellar-700">Annual rewards:</span>
                <span className="font-medium">
                  {formatCurrency(
                    calculation.calculation.finalCalculation.result
                      .estimatedAnnualRewards
                  )}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Penalty Information */}
        <div className="bg-red-50 rounded-lg p-4 border border-red-200">
          <div className="flex items-center gap-2 mb-3">
            <AlertTriangleIcon className="h-5 w-5 text-red-600" />
            <h4 className="font-medium text-red-900">
              Important: Penalty Information
            </h4>
          </div>
          <div className="space-y-2 text-sm">
            <div>
              <span className="font-medium text-red-900">
                Early Withdrawal:
              </span>
              <span className="ml-2 text-red-700">
                {calculation.penaltyInfo.earlyWithdrawal.description}
              </span>
            </div>
            <div>
              <span className="font-medium text-red-900">
                Mercenary Liquidity:
              </span>
              <span className="ml-2 text-red-700">
                {calculation.penaltyInfo.mercenaryLiquidity.description}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RewardCalculationBreakdown;
