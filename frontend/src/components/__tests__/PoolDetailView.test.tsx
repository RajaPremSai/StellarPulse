import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import "@testing-library/jest-dom";
import PoolDetailView from "../PoolDetailView";
import { PoolData, PoolHealthBreakdown } from "../../types";

const mockPool: PoolData = {
  id: "pool-1",
  assetPair: {
    assetA: "USDC",
    assetB: "XLM",
    assetACode: "USDC",
    assetBCode: "XLM",
  },
  currentAPY: 15.2,
  liquidityDepth: 2500000,
  volume24h: 450000,
  healthScore: 8500,
  corridorImportance: 9,
  baseRate: 8.0,
  totalLiquidity: 2500000,
  active: true,
  lastUpdate: new Date().toISOString(),
  userPosition: {
    id: "pos-1",
    poolId: "pool-1",
    amount: 50000,
    entryTime: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    lastClaim: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    accumulatedRewards: 1250,
    timeWeightedScore: 1.15,
    estimatedAPY: 15.2,
  },
};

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

const mockOnBack = vi.fn();

describe("PoolDetailView", () => {
  beforeEach(() => {
    mockOnBack.mockClear();
  });

  it("renders pool details correctly", () => {
    render(
      <PoolDetailView
        pool={mockPool}
        healthBreakdown={mockHealthBreakdown}
        onBack={mockOnBack}
      />
    );

    expect(screen.getByText("USDC/XLM Pool")).toBeInTheDocument();
    expect(screen.getByText("15.20%")).toBeInTheDocument();
    expect(screen.getByText("$2.50M")).toBeInTheDocument();
    expect(screen.getByText("$450K")).toBeInTheDocument();
    expect(screen.getByText("85.0/100")).toBeInTheDocument();
  });

  it("displays loading state correctly", () => {
    render(
      <PoolDetailView
        pool={mockPool}
        healthBreakdown={mockHealthBreakdown}
        onBack={mockOnBack}
        loading={true}
      />
    );

    expect(document.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("handles back button click", async () => {
    render(
      <PoolDetailView
        pool={mockPool}
        healthBreakdown={mockHealthBreakdown}
        onBack={mockOnBack}
      />
    );

    const backButton = screen.getByRole("button");
    await userEvent.click(backButton);

    expect(mockOnBack).toHaveBeenCalledTimes(1);
  });

  it("displays health metrics breakdown", () => {
    render(
      <PoolDetailView
        pool={mockPool}
        healthBreakdown={mockHealthBreakdown}
        onBack={mockOnBack}
      />
    );

    expect(screen.getByText("Health Metrics Breakdown")).toBeInTheDocument();
    expect(screen.getByText("Liquidity Score")).toBeInTheDocument();
    expect(screen.getByText("Volume Score")).toBeInTheDocument();
    expect(screen.getByText("Stability Score")).toBeInTheDocument();
    expect(screen.getByText("Efficiency Score")).toBeInTheDocument();
  });

  it("displays user position when available", () => {
    render(
      <PoolDetailView
        pool={mockPool}
        healthBreakdown={mockHealthBreakdown}
        onBack={mockOnBack}
      />
    );

    expect(screen.getByText("Your Position")).toBeInTheDocument();
    expect(screen.getByText("$50,000.00")).toBeInTheDocument();
    expect(screen.getByText("$1,250.00")).toBeInTheDocument();
  });
});
