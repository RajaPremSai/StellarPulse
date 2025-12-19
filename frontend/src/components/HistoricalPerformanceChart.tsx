import React, { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
} from "recharts";
import {
  TrendingUpIcon,
  TrendingDownIcon,
  BarChart3Icon,
  InfoIcon,
} from "lucide-react";
import { formatCurrency } from "../utils/format";

interface HistoricalDataPoint {
  timestamp: string;
  date: string;
  apy: number;
  healthScore: number;
  liquidityDepth: number;
  volume24h: number;
  volatilityScore: number;
  avgSlippage: number;
  totalRewardsDistributed: number;
}

interface TrendAnalysis {
  apyTrend: {
    direction: "up" | "down" | "stable";
    change: number;
    changeDisplay: string;
    period: string;
  };
  healthTrend: {
    direction: "up" | "down" | "stable";
    change: number;
    changeDisplay: string;
    period: string;
  };
  liquidityTrend: {
    direction: "up" | "down" | "stable";
    change: number;
    changeDisplay: string;
    period: string;
  };
  insights: string[];
}

interface HistoricalPerformanceChartProps {
  poolId: string;
  timeframe?: "7d" | "30d" | "90d" | "1y";
  onTrendChange?: (trend: TrendAnalysis) => void;
}

const HistoricalPerformanceChart: React.FC<HistoricalPerformanceChartProps> = ({
  poolId,
  timeframe = "30d",
  onTrendChange,
}) => {
  const [data, setData] = useState<HistoricalDataPoint[]>([]);
  const [trendAnalysis, setTrendAnalysis] = useState<TrendAnalysis | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTimeframe, setActiveTimeframe] = useState(timeframe);
  const [activeChart, setActiveChart] = useState<
    "apy" | "health" | "liquidity" | "volume"
  >("apy");

  useEffect(() => {
    const fetchHistoricalData = async () => {
      try {
        setLoading(true);
        setError(null);

        // Generate mock historical data since we don't have a real endpoint yet
        const mockData = generateMockHistoricalData(activeTimeframe);
        setData(mockData);

        // Calculate trend analysis
        const trends = calculateTrendAnalysis(mockData);
        setTrendAnalysis(trends);

        if (onTrendChange) {
          onTrendChange(trends);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        setLoading(false);
      }
    };

    fetchHistoricalData();
  }, [poolId, activeTimeframe, onTrendChange]);

  const generateMockHistoricalData = (
    period: string
  ): HistoricalDataPoint[] => {
    const days =
      period === "7d" ? 7 : period === "30d" ? 30 : period === "90d" ? 90 : 365;
    const points: HistoricalDataPoint[] = [];

    const baseAPY = 12.5;
    const baseHealth = 7500;
    const baseLiquidity = 2500000;
    const baseVolume = 150000;

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);

      // Add some realistic variance
      const apyVariance = (Math.random() - 0.5) * 4; // ±2% variance
      const healthVariance = (Math.random() - 0.5) * 2000; // ±1000 variance
      const liquidityVariance = (Math.random() - 0.5) * 500000; // ±250k variance
      const volumeVariance = (Math.random() - 0.5) * 50000; // ±25k variance

      // Add some trend over time
      const trendFactor = (days - i) / days;
      const apyTrend = Math.sin(trendFactor * Math.PI) * 2; // Sine wave trend
      const healthTrend = trendFactor * 500; // Gradual improvement

      points.push({
        timestamp: date.toISOString(),
        date: date.toLocaleDateString(),
        apy: Math.max(0, baseAPY + apyVariance + apyTrend),
        healthScore: Math.max(
          0,
          Math.min(10000, baseHealth + healthVariance + healthTrend)
        ),
        liquidityDepth: Math.max(0, baseLiquidity + liquidityVariance),
        volume24h: Math.max(0, baseVolume + volumeVariance),
        volatilityScore: Math.max(
          0,
          Math.min(10000, 2500 + (Math.random() - 0.5) * 1000)
        ),
        avgSlippage: Math.max(0, 150 + (Math.random() - 0.5) * 50),
        totalRewardsDistributed: Math.max(0, 50000 + Math.random() * 10000),
      });
    }

    return points;
  };

  const calculateTrendAnalysis = (
    data: HistoricalDataPoint[]
  ): TrendAnalysis => {
    if (data.length < 2) {
      return {
        apyTrend: {
          direction: "stable",
          change: 0,
          changeDisplay: "0%",
          period: activeTimeframe,
        },
        healthTrend: {
          direction: "stable",
          change: 0,
          changeDisplay: "0%",
          period: activeTimeframe,
        },
        liquidityTrend: {
          direction: "stable",
          change: 0,
          changeDisplay: "0%",
          period: activeTimeframe,
        },
        insights: ["Insufficient data for trend analysis"],
      };
    }

    const first = data[0];
    const last = data[data.length - 1];

    const apyChange = ((last.apy - first.apy) / first.apy) * 100;
    const healthChange =
      ((last.healthScore - first.healthScore) / first.healthScore) * 100;
    const liquidityChange =
      ((last.liquidityDepth - first.liquidityDepth) / first.liquidityDepth) *
      100;

    const getDirection = (change: number) => {
      if (Math.abs(change) < 1) return "stable";
      return change > 0 ? "up" : "down";
    };

    const insights: string[] = [];

    if (Math.abs(apyChange) > 5) {
      insights.push(
        `APY has ${
          apyChange > 0 ? "increased" : "decreased"
        } significantly by ${Math.abs(apyChange).toFixed(1)}%`
      );
    }

    if (Math.abs(healthChange) > 10) {
      insights.push(
        `Pool health has ${
          healthChange > 0 ? "improved" : "declined"
        } by ${Math.abs(healthChange).toFixed(1)}%`
      );
    }

    if (Math.abs(liquidityChange) > 15) {
      insights.push(
        `Liquidity has ${
          liquidityChange > 0 ? "grown" : "decreased"
        } by ${Math.abs(liquidityChange).toFixed(1)}%`
      );
    }

    if (insights.length === 0) {
      insights.push(
        "Pool metrics have remained relatively stable over this period"
      );
    }

    return {
      apyTrend: {
        direction: getDirection(apyChange),
        change: apyChange,
        changeDisplay: `${apyChange > 0 ? "+" : ""}${apyChange.toFixed(2)}%`,
        period: activeTimeframe,
      },
      healthTrend: {
        direction: getDirection(healthChange),
        change: healthChange,
        changeDisplay: `${healthChange > 0 ? "+" : ""}${healthChange.toFixed(
          2
        )}%`,
        period: activeTimeframe,
      },
      liquidityTrend: {
        direction: getDirection(liquidityChange),
        change: liquidityChange,
        changeDisplay: `${
          liquidityChange > 0 ? "+" : ""
        }${liquidityChange.toFixed(2)}%`,
        period: activeTimeframe,
      },
      insights,
    };
  };

  const getTrendIcon = (direction: "up" | "down" | "stable") => {
    switch (direction) {
      case "up":
        return <TrendingUpIcon className="h-4 w-4 text-green-600" />;
      case "down":
        return <TrendingDownIcon className="h-4 w-4 text-red-600" />;
      default:
        return <BarChart3Icon className="h-4 w-4 text-gray-600" />;
    }
  };

  const getTrendColor = (direction: "up" | "down" | "stable") => {
    switch (direction) {
      case "up":
        return "text-green-600";
      case "down":
        return "text-red-600";
      default:
        return "text-gray-600";
    }
  };

  const timeframeOptions = [
    { value: "7d", label: "7 Days" },
    { value: "30d", label: "30 Days" },
    { value: "90d", label: "90 Days" },
    { value: "1y", label: "1 Year" },
  ];

  const chartOptions = [
    { value: "apy", label: "APY", color: "#0ea5e9" },
    { value: "health", label: "Health Score", color: "#10b981" },
    { value: "liquidity", label: "Liquidity", color: "#8b5cf6" },
    { value: "volume", label: "Volume", color: "#f59e0b" },
  ];

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-6 bg-gray-200 rounded w-1/3"></div>
          <div className="h-64 bg-gray-100 rounded"></div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
        <div className="flex items-center gap-3 text-red-600">
          <InfoIcon className="h-5 w-5" />
          <span>Error loading historical data: {error}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BarChart3Icon className="h-6 w-6 text-stellar-600" />
            <h3 className="text-lg font-semibold text-gray-900">
              Historical Performance & Trends
            </h3>
          </div>

          <div className="flex items-center gap-3">
            {/* Chart Type Selector */}
            <div className="flex border border-gray-300 rounded-md">
              {chartOptions.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setActiveChart(option.value as any)}
                  className={`px-3 py-1 text-sm font-medium ${
                    activeChart === option.value
                      ? "bg-stellar-600 text-white"
                      : "bg-white text-gray-700 hover:bg-gray-50"
                  } ${
                    option.value === chartOptions[0].value ? "rounded-l-md" : ""
                  } ${
                    option.value === chartOptions[chartOptions.length - 1].value
                      ? "rounded-r-md"
                      : ""
                  } transition-colors`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {/* Timeframe Selector */}
            <div className="flex border border-gray-300 rounded-md">
              {timeframeOptions.map((option) => (
                <button
                  key={option.value}
                  onClick={() => setActiveTimeframe(option.value as any)}
                  className={`px-3 py-1 text-sm font-medium ${
                    activeTimeframe === option.value
                      ? "bg-stellar-600 text-white"
                      : "bg-white text-gray-700 hover:bg-gray-50"
                  } ${
                    option.value === timeframeOptions[0].value
                      ? "rounded-l-md"
                      : ""
                  } ${
                    option.value ===
                    timeframeOptions[timeframeOptions.length - 1].value
                      ? "rounded-r-md"
                      : ""
                  } transition-colors`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        {/* Trend Summary */}
        {trendAnalysis && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="text-sm font-medium text-gray-600">APY Trend</p>
                <p
                  className={`text-lg font-semibold ${getTrendColor(
                    trendAnalysis.apyTrend.direction
                  )}`}
                >
                  {trendAnalysis.apyTrend.changeDisplay}
                </p>
              </div>
              {getTrendIcon(trendAnalysis.apyTrend.direction)}
            </div>

            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="text-sm font-medium text-gray-600">
                  Health Trend
                </p>
                <p
                  className={`text-lg font-semibold ${getTrendColor(
                    trendAnalysis.healthTrend.direction
                  )}`}
                >
                  {trendAnalysis.healthTrend.changeDisplay}
                </p>
              </div>
              {getTrendIcon(trendAnalysis.healthTrend.direction)}
            </div>

            <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
              <div>
                <p className="text-sm font-medium text-gray-600">
                  Liquidity Trend
                </p>
                <p
                  className={`text-lg font-semibold ${getTrendColor(
                    trendAnalysis.liquidityTrend.direction
                  )}`}
                >
                  {trendAnalysis.liquidityTrend.changeDisplay}
                </p>
              </div>
              {getTrendIcon(trendAnalysis.liquidityTrend.direction)}
            </div>
          </div>
        )}

        {/* Chart */}
        <div className="h-64 mb-6">
          {activeChart === "apy" && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => `${value.toFixed(1)}%`}
                />
                <Tooltip
                  formatter={(value: number) => [`${value.toFixed(2)}%`, "APY"]}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="apy"
                  stroke="#0ea5e9"
                  fill="#0ea5e9"
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}

          {activeChart === "health" && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => `${(value / 100).toFixed(0)}/100`}
                />
                <Tooltip
                  formatter={(value: number) => [
                    `${(value / 100).toFixed(1)}/100`,
                    "Health Score",
                  ]}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Line
                  type="monotone"
                  dataKey="healthScore"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </LineChart>
            </ResponsiveContainer>
          )}

          {activeChart === "liquidity" && (
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => formatCurrency(value)}
                />
                <Tooltip
                  formatter={(value: number) => [
                    formatCurrency(value),
                    "Liquidity",
                  ]}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Area
                  type="monotone"
                  dataKey="liquidityDepth"
                  stroke="#8b5cf6"
                  fill="#8b5cf6"
                  fillOpacity={0.1}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}

          {activeChart === "volume" && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis
                  dataKey="date"
                  tick={{ fontSize: 12 }}
                  interval="preserveStartEnd"
                />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(value) => formatCurrency(value)}
                />
                <Tooltip
                  formatter={(value: number) => [
                    formatCurrency(value),
                    "24h Volume",
                  ]}
                  labelFormatter={(label) => `Date: ${label}`}
                />
                <Bar dataKey="volume24h" fill="#f59e0b" opacity={0.8} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Insights */}
        {trendAnalysis && (
          <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
            <div className="flex items-center gap-2 mb-3">
              <InfoIcon className="h-5 w-5 text-blue-600" />
              <h4 className="font-semibold text-blue-900">Key Insights</h4>
            </div>
            <ul className="space-y-1 text-sm text-blue-700">
              {trendAnalysis.insights.map((insight, index) => (
                <li key={index}>• {insight}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
};

export default HistoricalPerformanceChart;
