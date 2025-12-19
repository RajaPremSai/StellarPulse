import { render, screen } from "@testing-library/react";
import { vi } from "vitest";
import "@testing-library/jest-dom";
import HealthMetricsChart from "../HealthMetricsChart";
import { PoolHealthBreakdown } from "../../types";

// Mock recharts components
vi.mock("recharts", () => ({
  PieChart: ({ children }: any) => (
    <div data-testid="pie-chart">{children}</div>
  ),
  Pie: ({ data }: any) => (
    <div data-testid="pie" data-values={JSON.stringify(data)} />
  ),
  Cell: ({ fill }: any) => <div data-testid="cell" data-fill={fill} />,
  ResponsiveContainer: ({ children }: any) => (
    <div data-testid="responsive-container">{children}</div>
  ),
  Tooltip: ({ content }: any) => (
    <div data-testid="tooltip" data-content={content?.name} />
  ),
  Legend: ({ formatter }: any) => (
    <div data-testid="legend" data-formatter={formatter?.name} />
  ),
}));

const mockHealthBreakdown: PoolHealthBreakdown = {
  liquidityScore: 85,
  volumeScore: 78,
  stabilityScore: 92,
  efficiencyScore: 88,
  overallScore: 85,
  weights: {
    liquidity: 0.4,
    volume: 0.3,
    stability: 0.2,
    efficiency: 0.1,
  },
};

describe("HealthMetricsChart", () => {
  it("renders chart components correctly", () => {
    render(<HealthMetricsChart healthBreakdown={mockHealthBreakdown} />);

    expect(screen.getByTestId("responsive-container")).toBeInTheDocument();
    expect(screen.getByTestId("pie-chart")).toBeInTheDocument();
    expect(screen.getByTestId("pie")).toBeInTheDocument();
    expect(screen.getByTestId("tooltip")).toBeInTheDocument();
    expect(screen.getByTestId("legend")).toBeInTheDocument();
  });

  it("passes correct data to pie chart", () => {
    render(<HealthMetricsChart healthBreakdown={mockHealthBreakdown} />);

    const pieElement = screen.getByTestId("pie");
    const dataAttribute = pieElement.getAttribute("data-values");
    const data = JSON.parse(dataAttribute!);

    expect(data).toHaveLength(4);
    expect(data[0]).toEqual({
      name: "Liquidity",
      value: 85,
      weight: 0.4,
      color: "#3B82F6",
    });
    expect(data[1]).toEqual({
      name: "Volume",
      value: 78,
      weight: 0.3,
      color: "#10B981",
    });
    expect(data[2]).toEqual({
      name: "Stability",
      value: 92,
      weight: 0.2,
      color: "#F59E0B",
    });
    expect(data[3]).toEqual({
      name: "Efficiency",
      value: 88,
      weight: 0.1,
      color: "#8B5CF6",
    });
  });

  it("renders with correct dimensions", () => {
    render(<HealthMetricsChart healthBreakdown={mockHealthBreakdown} />);

    const container = screen.getByTestId("responsive-container").parentElement;
    expect(container).toHaveClass("w-full", "h-64");
  });

  it("handles different health breakdown values", () => {
    const differentBreakdown: PoolHealthBreakdown = {
      liquidityScore: 45,
      volumeScore: 67,
      stabilityScore: 23,
      efficiencyScore: 89,
      overallScore: 56,
      weights: {
        liquidity: 0.5,
        volume: 0.2,
        stability: 0.2,
        efficiency: 0.1,
      },
    };

    render(<HealthMetricsChart healthBreakdown={differentBreakdown} />);

    const pieElement = screen.getByTestId("pie");
    const dataAttribute = pieElement.getAttribute("data-values");
    const data = JSON.parse(dataAttribute!);

    expect(data[0].value).toBe(45);
    expect(data[0].weight).toBe(0.5);
    expect(data[1].value).toBe(67);
    expect(data[1].weight).toBe(0.2);
    expect(data[2].value).toBe(23);
    expect(data[2].weight).toBe(0.2);
    expect(data[3].value).toBe(89);
    expect(data[3].weight).toBe(0.1);
  });

  it("uses correct colors for each metric", () => {
    render(<HealthMetricsChart healthBreakdown={mockHealthBreakdown} />);

    const pieElement = screen.getByTestId("pie");
    const dataAttribute = pieElement.getAttribute("data-values");
    const data = JSON.parse(dataAttribute!);

    expect(data[0].color).toBe("#3B82F6"); // Blue for liquidity
    expect(data[1].color).toBe("#10B981"); // Green for volume
    expect(data[2].color).toBe("#F59E0B"); // Yellow for stability
    expect(data[3].color).toBe("#8B5CF6"); // Purple for efficiency
  });
});
