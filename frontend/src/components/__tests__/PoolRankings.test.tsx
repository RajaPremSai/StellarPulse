import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import "@testing-library/jest-dom";
import PoolRankings from "../PoolRankings";
import { PoolData } from "../../types";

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
  {
    id: "pool-3",
    assetPair: {
      assetA: "BTC",
      assetB: "USDC",
      assetACode: "BTC",
      assetBCode: "USDC",
    },
    currentAPY: 8.5,
    liquidityDepth: 5200000,
    volume24h: 890000,
    healthScore: 6800,
    corridorImportance: 6,
    baseRate: 5.0,
    totalLiquidity: 5200000,
    active: false,
    lastUpdate: new Date().toISOString(),
  },
];

const mockOnPoolSelect = vi.fn();

describe("PoolRankings", () => {
  beforeEach(() => {
    mockOnPoolSelect.mockClear();
  });

  it("renders pool rankings with correct data", () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    expect(screen.getByText("Pool Rankings (3)")).toBeInTheDocument();
    expect(screen.getByText("USDC/XLM")).toBeInTheDocument();
    expect(screen.getByText("EURC/XLM")).toBeInTheDocument();
    expect(screen.getByText("BTC/USDC")).toBeInTheDocument();
  });

  it("displays loading state correctly", () => {
    render(
      <PoolRankings pools={[]} onPoolSelect={mockOnPoolSelect} loading={true} />
    );

    expect(document.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("handles pool selection", async () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    const poolRow = screen.getByText("USDC/XLM").closest("tr");
    expect(poolRow).toBeInTheDocument();

    await userEvent.click(poolRow!);
    expect(mockOnPoolSelect).toHaveBeenCalledWith("pool-1");
  });

  it("sorts pools by APY correctly", async () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    const apyHeader = screen.getByText("APY").closest("th");
    await userEvent.click(apyHeader!);

    const rows = screen.getAllByRole("row");
    // First row is header, second should be lowest APY (BTC/USDC with 8.5%)
    expect(rows[1]).toHaveTextContent("BTC/USDC");
  });

  it("filters pools by search term", async () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    const searchInput = screen.getByPlaceholderText("Search pools...");
    await userEvent.type(searchInput, "USDC");

    await waitFor(() => {
      expect(screen.getByText("Pool Rankings (2)")).toBeInTheDocument();
      expect(screen.getByText("USDC/XLM")).toBeInTheDocument();
      expect(screen.getByText("BTC/USDC")).toBeInTheDocument();
      expect(screen.queryByText("EURC/XLM")).not.toBeInTheDocument();
    });
  });

  it("shows filters when filter button is clicked", async () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    const filterButton = screen.getByText("Filters");
    await userEvent.click(filterButton);

    expect(screen.getByText("Filter Pools")).toBeInTheDocument();
    expect(screen.getByText("APY Range (%)")).toBeInTheDocument();
  });

  it("displays empty state when no pools match filters", async () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    const searchInput = screen.getByPlaceholderText("Search pools...");
    await userEvent.type(searchInput, "NONEXISTENT");

    await waitFor(() => {
      expect(
        screen.getByText("No pools match your current filters")
      ).toBeInTheDocument();
    });
  });

  it("displays correct status badges", () => {
    render(<PoolRankings pools={mockPools} onPoolSelect={mockOnPoolSelect} />);

    const activeStatuses = screen.getAllByText("Active");
    const inactiveStatuses = screen.getAllByText("Inactive");

    expect(activeStatuses).toHaveLength(2);
    expect(inactiveStatuses).toHaveLength(1);
  });

  it("shows user position when available", () => {
    const poolsWithPosition = [
      {
        ...mockPools[0],
        userPosition: {
          id: "pos-1",
          poolId: "pool-1",
          amount: 50000,
          entryTime: new Date().toISOString(),
          lastClaim: new Date().toISOString(),
          accumulatedRewards: 1250,
          timeWeightedScore: 1.15,
          estimatedAPY: 15.2,
        },
      },
    ];

    render(
      <PoolRankings pools={poolsWithPosition} onPoolSelect={mockOnPoolSelect} />
    );

    expect(
      screen.getByText("Your Position:", { exact: false })
    ).toBeInTheDocument();
    expect(screen.getByText(/\$50\.0K/)).toBeInTheDocument();
  });
});
