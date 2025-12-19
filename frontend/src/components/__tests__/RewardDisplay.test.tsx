import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import "@testing-library/jest-dom";
import RewardDisplay from "../RewardDisplay";
import { RewardData, PoolData } from "../../types";

const mockRewards: RewardData[] = [
  {
    id: "reward-1",
    userAddress: "user-1",
    poolId: "pool-1",
    amount: 1250,
    assetCode: "USDC",
    earnedAt: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000).toISOString(),
    claimed: false,
  },
  {
    id: "reward-2",
    userAddress: "user-1",
    poolId: "pool-2",
    amount: 850,
    assetCode: "EURC",
    earnedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
    claimed: false,
  },
  {
    id: "reward-3",
    userAddress: "user-1",
    poolId: "pool-1",
    amount: 500,
    assetCode: "USDC",
    earnedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString(),
    claimedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    claimed: true,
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

const mockOnClaimReward = vi.fn();

describe("RewardDisplay", () => {
  beforeEach(() => {
    mockOnClaimReward.mockClear();
  });

  it("renders reward summary correctly", () => {
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.getByText("Available Rewards")).toBeInTheDocument();
    expect(screen.getByText("$2,100.00")).toBeInTheDocument(); // 1250 + 850
    expect(screen.getByText("2 rewards")).toBeInTheDocument();

    expect(screen.getByText("Total Claimed")).toBeInTheDocument();
    expect(screen.getByText("$500.00")).toBeInTheDocument();
    expect(screen.getByText("1 reward claimed")).toBeInTheDocument();
  });

  it("displays loading state correctly", () => {
    render(
      <RewardDisplay
        rewards={[]}
        pools={[]}
        onClaimReward={mockOnClaimReward}
        loading={true}
      />
    );

    expect(screen.getByRole("generic")).toHaveClass("animate-pulse");
  });

  it("shows empty state when no rewards", () => {
    render(
      <RewardDisplay
        rewards={[]}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.getByText("No rewards yet")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Start providing liquidity to earn rewards from the adaptive incentive engine."
      )
    ).toBeInTheDocument();
  });

  it("handles individual reward claim", async () => {
    const user = userEvent.setup();
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    const claimButtons = screen.getAllByText("Claim");
    expect(claimButtons).toHaveLength(3); // 2 individual + 1 "Claim All"

    await user.click(claimButtons[1]); // Click first individual claim button
    expect(mockOnClaimReward).toHaveBeenCalledWith("reward-1");
  });

  it("handles claim all rewards", async () => {
    const user = userEvent.setup();
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    const claimAllButton = screen.getByText("Claim All");
    await user.click(claimAllButton);

    expect(mockOnClaimReward).toHaveBeenCalledTimes(2);
    expect(mockOnClaimReward).toHaveBeenCalledWith("reward-1");
    expect(mockOnClaimReward).toHaveBeenCalledWith("reward-2");
  });

  it("displays unclaimed rewards section", () => {
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.getByText("Unclaimed Rewards (2)")).toBeInTheDocument();
    expect(screen.getByText("USDC/XLM Pool Reward")).toBeInTheDocument();
    expect(screen.getByText("EURC/XLM Pool Reward")).toBeInTheDocument();
  });

  it("displays recent claims section", () => {
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.getByText("Recent Claims (1)")).toBeInTheDocument();
    expect(screen.getByText("Claimed")).toBeInTheDocument();
  });

  it("shows correct asset codes and amounts", () => {
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.getByText("$1,250.00")).toBeInTheDocument();
    expect(screen.getByText("$850.00")).toBeInTheDocument();
    expect(screen.getAllByText("USDC")).toHaveLength(2); // One in unclaimed, one in claimed
    expect(screen.getByText("EURC")).toBeInTheDocument();
  });

  it("does not show claim all button when no unclaimed rewards", () => {
    const claimedRewards = mockRewards.map((reward) => ({
      ...reward,
      claimed: true,
    }));
    render(
      <RewardDisplay
        rewards={claimedRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.queryByText("Claim All")).not.toBeInTheDocument();
    expect(screen.getByText("$0.00")).toBeInTheDocument(); // Available rewards should be 0
  });

  it("displays correct time information", () => {
    render(
      <RewardDisplay
        rewards={mockRewards}
        pools={mockPools}
        onClaimReward={mockOnClaimReward}
      />
    );

    expect(screen.getByText(/Earned \d+d ago/)).toBeInTheDocument();
    expect(screen.getByText(/Claimed \d+d ago/)).toBeInTheDocument();
  });
});
