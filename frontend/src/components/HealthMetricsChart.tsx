import React from "react";
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from "recharts";
import { PoolHealthBreakdown } from "../types";

interface HealthMetricsChartProps {
  healthBreakdown: PoolHealthBreakdown;
}

const HealthMetricsChart: React.FC<HealthMetricsChartProps> = ({
  healthBreakdown,
}) => {
  const data = [
    {
      name: "Liquidity",
      value: healthBreakdown.liquidityScore,
      weight: healthBreakdown.weights.liquidity,
      color: "#3B82F6",
    },
    {
      name: "Volume",
      value: healthBreakdown.volumeScore,
      weight: healthBreakdown.weights.volume,
      color: "#10B981",
    },
    {
      name: "Stability",
      value: healthBreakdown.stabilityScore,
      weight: healthBreakdown.weights.stability,
      color: "#F59E0B",
    },
    {
      name: "Efficiency",
      value: healthBreakdown.efficiencyScore,
      weight: healthBreakdown.weights.efficiency,
      color: "#8B5CF6",
    },
  ];

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-3 border border-gray-200 rounded-lg shadow-lg">
          <p className="font-medium text-gray-900">{data.name} Score</p>
          <p className="text-sm text-gray-600">
            Value: {data.value.toFixed(1)}/100
          </p>
          <p className="text-sm text-gray-600">
            Weight: {(data.weight * 100).toFixed(0)}%
          </p>
        </div>
      );
    }
    return null;
  };

  const CustomLabel = ({
    cx,
    cy,
    midAngle,
    innerRadius,
    outerRadius,
    value,
  }: any) => {
    const RADIAN = Math.PI / 180;
    const radius = innerRadius + (outerRadius - innerRadius) * 0.5;
    const x = cx + radius * Math.cos(-midAngle * RADIAN);
    const y = cy + radius * Math.sin(-midAngle * RADIAN);

    return (
      <text
        x={x}
        y={y}
        fill="white"
        textAnchor={x > cx ? "start" : "end"}
        dominantBaseline="central"
        fontSize="12"
        fontWeight="600"
      >
        {value.toFixed(0)}
      </text>
    );
  };

  return (
    <div className="w-full h-64">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            labelLine={false}
            label={CustomLabel}
            outerRadius={80}
            fill="#8884d8"
            dataKey="value"
          >
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip content={<CustomTooltip />} />
          <Legend
            verticalAlign="bottom"
            height={36}
            formatter={(value, entry: any) => (
              <span style={{ color: entry.color }}>
                {value} ({(entry.payload.weight * 100).toFixed(0)}%)
              </span>
            )}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
};

export default HealthMetricsChart;
