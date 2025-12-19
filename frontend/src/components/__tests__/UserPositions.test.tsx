import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import "@testing-library/jest-dom";
import UserPositions from "../UserPositions";
import { UserPosition, PoolData } from "../../types";

const mockPositions: UserPosition[] = [
  {
    id: "pos-1",
    poolId: "pool-1",
    amount: 50000,
    entryTime: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    lastClaim: new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString(),
    accumulatedRewards: 1250,
    timeWeightedScore: 1.15,
    estimatedAPY: 15.2,
  },
  {
    id: "pos-2",
    poolId: "pool-2",
    amount: 25000,
    entryTime: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString(),
    lastClaim: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    accumulatedRewards: 0,
    timeWeightedScore: 1.25,
    estimatedAPY: 12.8,
  },
];

const mockPools: PoolData[] = [
  {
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
  },
  {
    id: "pool-2",
    assetPair: {
      assetA: "EURC",
      assetB: "XLM",
      assetACode: "EURC",
      assetBCode: "XLM",
    },
    currentAPY: 12.8,
    liquidityDepth: 1800000,
    volume24h: 320000,
    healthScore: 7200,
    corridorImportance: 8,
    baseRate: 6.5,
    totalLiquidity: 1800000,
    active: true,
    lastUpdate: new Date().toISOString(),
  },
];

const mockOnPoolSelect = vi.fn();
const mockOnClaimRewards = vi.fn();

describe("UserPositions", () => {
  beforeEach(() => {
    mockOnPoolSelect.mockClear();
    mockOnClaimRewards.mockClear();
  });

  it("renders user positions correctly", () => {
    render(
      <UserPositions
        positions={mockPositions}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    expect(screen.getByText("Your Positions")).toBeInTheDocument();
    expect(screen.getByText("$75,000.00")).toBeInTheDocument(); // Total value
    expect(screen.getByText("$1,250.00")).toBeInTheDocument(); // Total rewards
    expect(screen.getByText("USDC/XLM")).toBeInTheDocument();
    expect(screen.getByText("EURC/XLM")).toBeInTheDocument();
  });

  it("displays loading state correctly", () => {
    render(
      <UserPositions
        positions={[]}
        pools={[]}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
        loading={true}
      />
    );

    expect(screen.getByRole("generic")).toHaveClass("animate-pulse");
  });

  it("shows empty state when no positions", () => {
    render(
      <UserPositions
        positions={[]}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    expect(screen.getByText("No positions yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Start providing liquidity to earn rewards from the adaptive incentive engine."
      )
    ).toBeInTheDocument();
  });

  it("handles pool selection", async () => {
    const user = userEvent.setup();
    render(
      <UserPositions
        positions={mockPositions}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    const poolPosition = screen
      .getByText("USDC/XLM")
      .closest('div[class*="cursor-pointer"]');
    expect(poolPosition).toBeInTheDocument();

    await user.click(poolPosition!);
    expect(mockOnPoolSelect).toHaveBeenCalledWith("pool-1");
  });

  it("switches between active positions and rewards tabs", async () => {
    const user = userEvent.setup();
    render(
      <UserPositions
        positions={mockPositions}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    // Should start on active positions tab
    expect(screen.getByText("Active Positions (2)")).toHaveClass(
      "text-stellar-600"
    );

    // Switch to rewards tab
    const rewardsTab = screen.getByText("Rewards (1)");
    await user.click(rewardsTab);

    expect(rewardsTab).toHaveClass("text-stellar-600");
  });

  it("shows claim button for positions with rewards", async () => {
    const user = userEvent.setup();
    render(
      <UserPositions
        positions={mockPositions}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    // Switch to rewards tab
    const rewardsTab = screen.getByText("Rewards (1)");
    await user.click(rewardsTab);

    const claimButton = screen.getByText("Claim");
    expect(claimButton).toBeInTheDocument();

    await user.click(claimButton);
    expect(mockOnClaimRewards).toHaveBeenCalledWith("pos-1");
  });

  it("displays correct summary statistics", () => {
    render(
      <UserPositions
        positions={mockPositions}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    expect(screen.getByText("$75,000.00")).toBeInTheDocument(); // Total value (50k + 25k)
    expect(screen.getByText("$1,250.00")).toBeInTheDocument(); // Total rewards
    expect(screen.getByText("14.00%")).toBeInTheDocument(); // Average APY ((15.2 + 12.8) / 2)
    expect(screen.getByText("Across 2 pools")).toBeInTheDocument();
  });

  it("shows no rewards message when no rewards available", async () => {
    const user = userEvent.setup();
    const positionsWithoutRewards = mockPositions.map((pos) => ({
      ...pos,
      accumulatedRewards: 0,
    }));

    render(
      <UserPositions
        positions={positionsWithoutRewards}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    // Switch to rewards tab
    const rewardsTab = screen.getByText("Rewards (0)");
    await user.click(rewardsTab);

    expect(screen.getByText("No rewards yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Rewards accumulate over time based on your liquidity provision and pool health."
      )
    ).toBeInTheDocument();
  });

  it("displays position details correctly", () => {
    render(
      <UserPositions
        positions={mockPositions}
        pools={mockPools}
        onPoolSelect={mockOnPoolSelect}
        onClaimRewards={mockOnClaimRewards}
      />
    );

    // Check first position details
    expect(screen.getByText("1.15")).toBeInTheDocument(); // Time score
    expect(screen.getByText("85.0/100")).toBeInTheDocument(); // Pool health
    expect(screen.getByText("15.20% APY")).toBeInTheDocument(); // APY
  });
});
