import React, { useState } from "react";
import {
  InfoIcon,
  CalculatorIcon,
  TrendingUpIcon,
  BookOpenIcon,
  EyeIcon,
  SettingsIcon,
} from "lucide-react";
import RewardCalculationBreakdown from "./RewardCalculationBreakdown";
import APYCalculator from "./APYCalculator";
import HistoricalPerformanceChart from "./HistoricalPerformanceChart";
import HelpDocumentation from "./HelpDocumentation";
import EducationalTooltip from "./EducationalTooltip";
import { useWallet } from "../contexts/WalletContext";

interface TransparencyDashboardProps {
  poolId: string;
  initialAmount?: number;
  className?: string;
}

const TransparencyDashboard: React.FC<TransparencyDashboardProps> = ({
  poolId,
  initialAmount = 1000,
  className = "",
}) => {
  const { publicKey } = useWallet();
  const [activeTab, setActiveTab] = useState<
    "breakdown" | "calculator" | "history" | "help"
  >("breakdown");
  const [currentAPY, setCurrentAPY] = useState<number | null>(null);

  const tabs = [
    {
      id: "breakdown",
      label: "Calculation Breakdown",
      icon: InfoIcon,
      description:
        "Step-by-step explanation of how your rewards are calculated",
    },
    {
      id: "calculator",
      label: "APY Calculator",
      icon: CalculatorIcon,
      description:
        "Interactive tool to explore different scenarios and parameters",
    },
    {
      id: "history",
      label: "Historical Performance",
      icon: TrendingUpIcon,
      description: "Charts and trends showing pool performance over time",
    },
    {
      id: "help",
      label: "Help & Documentation",
      icon: BookOpenIcon,
      description: "Comprehensive guide to understanding the incentive system",
    },
  ];

  const tooltipContent = {
    transparency: {
      title: "Transparency Features",
      description:
        "This dashboard provides complete transparency into how incentive rates are calculated, allowing you to understand exactly why you receive certain rewards and how to optimize them.",
      relatedTerms: ["APY", "Pool Health", "Reward Calculation"],
    },
    realTime: {
      title: "Real-Time Calculations",
      description:
        "All calculations are performed in real-time using current pool metrics and your actual position data, ensuring accuracy and up-to-date information.",
      relatedTerms: ["Pool Metrics", "Live Data"],
    },
  };

  return (
    <div className={`space-y-6 ${className}`}>
      {/* Header */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-start justify-between">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <EyeIcon className="h-6 w-6 text-stellar-600" />
              <h2 className="text-xl font-semibold text-gray-900">
                Incentive Transparency Dashboard
              </h2>
              <EducationalTooltip content={tooltipContent.transparency} />
            </div>
            <p className="text-gray-600 mb-4">
              Complete transparency into reward calculations, historical
              performance, and system mechanics
            </p>

            {currentAPY && (
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-600">Current APY:</span>
                  <span className="text-lg font-semibold text-stellar-600">
                    {currentAPY.toFixed(2)}%
                  </span>
                  <EducationalTooltip content={tooltipContent.realTime} />
                </div>
                {publicKey && (
                  <div className="flex items-center gap-2">
                    <span className="text-sm text-gray-600">Connected as:</span>
                    <span className="text-sm font-mono bg-gray-100 px-2 py-1 rounded">
                      {publicKey.slice(0, 8)}...{publicKey.slice(-8)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <SettingsIcon className="h-5 w-5 text-gray-400" />
            <span className="text-sm text-gray-500">Pool: {poolId}</span>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6" aria-label="Tabs">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-4 px-1 border-b-2 font-medium text-sm whitespace-nowrap flex items-center gap-2 ${
                  activeTab === tab.id
                    ? "border-stellar-500 text-stellar-600"
                    : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
                } transition-colors`}
              >
                <tab.icon className="h-4 w-4" />
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        {/* Tab Description */}
        <div className="px-6 py-3 bg-gray-50 border-b border-gray-200">
          <p className="text-sm text-gray-600">
            {tabs.find((tab) => tab.id === activeTab)?.description}
          </p>
        </div>

        {/* Tab Content */}
        <div className="p-6">
          {activeTab === "breakdown" && (
            <RewardCalculationBreakdown
              poolId={poolId}
              amount={initialAmount}
              userAddress={publicKey || undefined}
              onCalculationUpdate={setCurrentAPY}
            />
          )}

          {activeTab === "calculator" && (
            <APYCalculator
              poolId={poolId}
              initialAmount={initialAmount}
              onAPYChange={setCurrentAPY}
            />
          )}

          {activeTab === "history" && (
            <HistoricalPerformanceChart poolId={poolId} timeframe="30d" />
          )}

          {activeTab === "help" && (
            <HelpDocumentation searchable={true} collapsible={true} />
          )}
        </div>
      </div>

      {/* Quick Stats Footer */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <InfoIcon className="h-4 w-4 text-blue-600" />
            <span className="text-sm font-medium text-gray-700">
              Calculation Method
            </span>
          </div>
          <p className="text-xs text-gray-600">
            Dynamic, real-time calculations based on pool health and user
            behavior
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUpIcon className="h-4 w-4 text-green-600" />
            <span className="text-sm font-medium text-gray-700">
              Update Frequency
            </span>
          </div>
          <p className="text-xs text-gray-600">
            Pool metrics updated every 60 seconds for accurate rewards
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <CalculatorIcon className="h-4 w-4 text-purple-600" />
            <span className="text-sm font-medium text-gray-700">
              Transparency Level
            </span>
          </div>
          <p className="text-xs text-gray-600">
            Complete formula breakdown with step-by-step explanations
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-4">
          <div className="flex items-center gap-2 mb-2">
            <BookOpenIcon className="h-4 w-4 text-orange-600" />
            <span className="text-sm font-medium text-gray-700">
              Educational Support
            </span>
          </div>
          <p className="text-xs text-gray-600">
            Comprehensive help system with examples and explanations
          </p>
        </div>
      </div>
    </div>
  );
};

export default TransparencyDashboard;
