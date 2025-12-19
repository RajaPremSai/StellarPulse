import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "react-query";
import { BrowserRouter } from "react-router-dom";
import { vi, describe, test, expect, beforeEach, afterEach } from "vitest";
import App from "../App";
import { WalletProvider } from "../contexts/WalletContext";

// Mock Freighter API
const mockFreighter = {
  isConnected: vi.fn(),
  getPublicKey: vi.fn(),
  signTransaction: vi.fn(),
  getNetwork: vi.fn(),
};

// Mock API responses
const mockApiResponses = {
  pools: {
    pools: [
      {
        id: "USDC-XLM-001",
        assetPair: { assetA: "USDC", assetB: "XLM" },
        currentAPY: 12.5,
        liquidityDepth: 5000000,
        volume24h: 1000000,
        healthScore: 8500,
        corridorImportance: 8,
      },
      {
        id: "EURC-XLM-002",
        assetPair: { assetA: "EURC", assetB: "XLM" },
        currentAPY: 10.2,
        liquidityDepth: 3000000,
        volume24h: 750000,
        healthScore: 7800,
        corridorImportance: 7,
      },
    ],
  },
  positions: {
    positions: [
      {
        id: "pos-1",
        poolId: "USDC-XLM-001",
        amount: "1000000000",
        entryTime: Date.now() - 86400000, // 1 day ago
        currentValue: 1000,
        accruedRewards: 125,
      },
    ],
    totalValue: 1000,
    totalRewards: 125,
    activePositions: 1,
  },
  rewards: {
    rewards: [
      {
        id: "reward-1",
        poolId: "USDC-XLM-001",
        amount: "125000000",
        assetCode: "USDC",
        earnedAt: Date.now() - 3600000, // 1 hour ago
        claimed: false,
      },
    ],
    claimableAmount: "125000000",
    breakdown: {
      baseRate: 5000,
      healthMultiplier: 1.7,
      timeBonus: 1.01,
      corridorWeight: 1.6,
      finalRate: 13750,
    },
  },
};

// Mock fetch
global.fetch = vi.fn();

const createWrapper = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <WalletProvider>{children}</WalletProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

describe("End-to-End Integration Tests", () => {
  let mockFetch: any;

  beforeEach(() => {
    mockFetch = vi.mocked(fetch);

    // Setup default API responses
    mockFetch.mockImplementation((url: string) => {
      if (url.includes("/api/v1/pools") && !url.includes("/pools/")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockApiResponses.pools),
        });
      }

      if (url.includes("/api/v1/pools/")) {
        const poolId = url.split("/").pop();
        const pool = mockApiResponses.pools.pools.find((p) => p.id === poolId);
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve({ pool }),
        });
      }

      if (url.includes("/api/v1/positions/")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockApiResponses.positions),
        });
      }

      if (url.includes("/api/v1/rewards/")) {
        return Promise.resolve({
          ok: true,
          json: () => Promise.resolve(mockApiResponses.rewards),
        });
      }

      return Promise.resolve({
        ok: false,
        status: 404,
        json: () => Promise.resolve({ error: "Not found" }),
      });
    });

    // Setup Freighter mock
    (window as any).freighter = mockFreighter;
    mockFreighter.isConnected.mockResolvedValue(false);
    mockFreighter.getNetwork.mockResolvedValue("TESTNET");
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("Complete User Journey", () => {
    test("Should handle full liquidity provider workflow", async () => {
      const Wrapper = createWrapper();

      render(<App />, { wrapper: Wrapper });

      // Step 1: User sees pool rankings on dashboard
      await waitFor(() => {
        expect(screen.getByText("Pool Rankings")).toBeInTheDocument();
      });

      // Verify pools are displayed
      await waitFor(() => {
        expect(screen.getByText("USDC-XLM-001")).toBeInTheDocument();
        expect(screen.getByText("EURC-XLM-002")).toBeInTheDocument();
      });

      // Verify APY information is shown
      expect(screen.getByText("12.5%")).toBeInTheDocument();
      expect(screen.getByText("10.2%")).toBeInTheDocument();

      // Step 2: User clicks on a specific pool
      const poolLink = screen.getByText("USDC-XLM-001");
      fireEvent.click(poolLink);

      // Should show pool details
      await waitFor(() => {
        expect(screen.getByText("Pool Details")).toBeInTheDocument();
      });

      // Verify pool metrics are displayed
      expect(screen.getByText("Health Score")).toBeInTheDocument();
      expect(screen.getByText("85.0%")).toBeInTheDocument(); // 8500/10000

      // Step 3: User connects wallet
      const connectButton = screen.getByText("Connect Wallet");
      fireEvent.click(connectButton);

      // Mock successful wallet connection
      mockFreighter.isConnected.mockResolvedValue(true);
      mockFreighter.getPublicKey.mockResolvedValue(
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU"
      );

      await waitFor(() => {
        expect(screen.getByText("Connected")).toBeInTheDocument();
      });

      // Step 4: User views their positions
      await waitFor(() => {
        expect(screen.getByText("Your Positions")).toBeInTheDocument();
      });

      // Verify position information is displayed
      expect(screen.getByText("$1,000")).toBeInTheDocument(); // Position value
      expect(screen.getByText("$125")).toBeInTheDocument(); // Accrued rewards

      // Step 5: User views reward breakdown
      const rewardBreakdownButton = screen.getByText("View Breakdown");
      fireEvent.click(rewardBreakdownButton);

      await waitFor(() => {
        expect(screen.getByText("Reward Calculation")).toBeInTheDocument();
      });

      // Verify breakdown components
      expect(screen.getByText("Base Rate")).toBeInTheDocument();
      expect(screen.getByText("Health Multiplier")).toBeInTheDocument();
      expect(screen.getByText("Time Bonus")).toBeInTheDocument();
      expect(screen.getByText("Corridor Weight")).toBeInTheDocument();

      // Step 6: User claims rewards
      const claimButton = screen.getByText("Claim Rewards");
      fireEvent.click(claimButton);

      // Mock successful transaction signing
      mockFreighter.signTransaction.mockResolvedValue("signed-transaction-xdr");

      // Mock successful claim API response
      mockFetch.mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: () =>
            Promise.resolve({
              success: true,
              transactionHash: "abc123def456",
              claimedAmount: "125000000",
            }),
        })
      );

      await waitFor(() => {
        expect(
          screen.getByText("Rewards Claimed Successfully")
        ).toBeInTheDocument();
      });

      // Verify transaction hash is displayed
      expect(screen.getByText("abc123def456")).toBeInTheDocument();
    });

    test("Should handle wallet connection errors gracefully", async () => {
      const Wrapper = createWrapper();

      render(<App />, { wrapper: Wrapper });

      // Mock wallet connection failure
      mockFreighter.isConnected.mockRejectedValue(
        new Error("Wallet not available")
      );

      const connectButton = screen.getByText("Connect Wallet");
      fireEvent.click(connectButton);

      await waitFor(() => {
        expect(
          screen.getByText("Wallet connection failed")
        ).toBeInTheDocument();
      });

      // User should be able to retry
      const retryButton = screen.getByText("Retry Connection");
      expect(retryButton).toBeInTheDocument();
    });

    test("Should handle API errors gracefully", async () => {
      const Wrapper = createWrapper();

      // Mock API failure
      mockFetch.mockImplementation(() =>
        Promise.resolve({
          ok: false,
          status: 500,
          json: () => Promise.resolve({ error: "Internal server error" }),
        })
      );

      render(<App />, { wrapper: Wrapper });

      await waitFor(() => {
        expect(screen.getByText("Failed to load pools")).toBeInTheDocument();
      });

      // Should show retry option
      const retryButton = screen.getByText("Retry");
      expect(retryButton).toBeInTheDocument();
    });
  });

  describe("Real-time Updates", () => {
    test("Should update pool data when metrics change", async () => {
      const Wrapper = createWrapper();

      render(<App />, { wrapper: Wrapper });

      // Initial load
      await waitFor(() => {
        expect(screen.getByText("12.5%")).toBeInTheDocument();
      });

      // Simulate metrics update
      const updatedPools = {
        pools: [
          {
            ...mockApiResponses.pools.pools[0],
            currentAPY: 15.2, // Updated APY
            healthScore: 9000, // Updated health score
          },
          mockApiResponses.pools.pools[1],
        ],
      };

      mockFetch.mockImplementationOnce(() =>
        Promise.resolve({
          ok: true,
          json: () => Promise.resolve(updatedPools),
        })
      );

      // Trigger refresh (this would normally happen automatically)
      const refreshButton = screen.getByText("Refresh");
      fireEvent.click(refreshButton);

      await waitFor(() => {
        expect(screen.getByText("15.2%")).toBeInTheDocument();
      });
    });

    test("Should update user positions in real-time", async () => {
      const Wrapper = createWrapper();

      // Mock connected wallet
      mockFreighter.isConnected.mockResolvedValue(true);
      mockFreighter.getPublicKey.mockResolvedValue(
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU"
      );

      render(<App />, { wrapper: Wrapper });

      await waitFor(() => {
        expect(screen.getByText("$125")).toBeInTheDocument(); // Initial rewards
      });

      // Simulate reward accumulation
      const updatedRewards = {
        ...mockApiResponses.rewards,
        rewards: [
          {
            ...mockApiResponses.rewards.rewards[0],
            amount: "150000000", // Increased rewards
          },
        ],
        claimableAmount: "150000000",
      };

      mockFetch.mockImplementationOnce((url: string) => {
        if (url.includes("/api/v1/rewards/")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(updatedRewards),
          });
        }
        return mockFetch(url);
      });

      // Wait for automatic refresh (or trigger manually)
      await waitFor(
        () => {
          expect(screen.getByText("$150")).toBeInTheDocument();
        },
        { timeout: 5000 }
      );
    });
  });

  describe("Performance Under Load", () => {
    test("Should handle rapid user interactions", async () => {
      const Wrapper = createWrapper();

      render(<App />, { wrapper: Wrapper });

      await waitFor(() => {
        expect(screen.getByText("Pool Rankings")).toBeInTheDocument();
      });

      // Rapidly click between different pools
      const pools = ["USDC-XLM-001", "EURC-XLM-002"];

      for (let i = 0; i < 10; i++) {
        const poolName = pools[i % pools.length];
        const poolLink = screen.getByText(poolName);
        fireEvent.click(poolLink);

        // Small delay to simulate real user behavior
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      // Should still be responsive
      await waitFor(() => {
        expect(screen.getByText("Pool Details")).toBeInTheDocument();
      });
    });

    test("Should handle multiple simultaneous API calls", async () => {
      const Wrapper = createWrapper();

      // Mock connected wallet
      mockFreighter.isConnected.mockResolvedValue(true);
      mockFreighter.getPublicKey.mockResolvedValue(
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU"
      );

      render(<App />, { wrapper: Wrapper });

      // Trigger multiple data fetches simultaneously
      const refreshButtons = screen.getAllByText("Refresh");
      refreshButtons.forEach((button) => fireEvent.click(button));

      // Should handle concurrent requests without errors
      await waitFor(() => {
        expect(screen.getByText("Pool Rankings")).toBeInTheDocument();
        expect(screen.getByText("Your Positions")).toBeInTheDocument();
      });

      // Verify all data is still displayed correctly
      expect(screen.getByText("USDC-XLM-001")).toBeInTheDocument();
      expect(screen.getByText("$1,000")).toBeInTheDocument();
    });
  });

  describe("Error Recovery", () => {
    test("Should recover from network failures", async () => {
      const Wrapper = createWrapper();

      // Start with network failure
      mockFetch.mockRejectedValueOnce(new Error("Network error"));

      render(<App />, { wrapper: Wrapper });

      await waitFor(() => {
        expect(screen.getByText("Network error")).toBeInTheDocument();
      });

      // Restore network and retry
      mockFetch.mockImplementation((url: string) => {
        if (url.includes("/api/v1/pools") && !url.includes("/pools/")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockApiResponses.pools),
          });
        }
        return Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ error: "Not found" }),
        });
      });

      const retryButton = screen.getByText("Retry");
      fireEvent.click(retryButton);

      await waitFor(() => {
        expect(screen.getByText("USDC-XLM-001")).toBeInTheDocument();
      });
    });

    test("Should handle partial data loading", async () => {
      const Wrapper = createWrapper();

      // Mock partial API failure
      mockFetch.mockImplementation((url: string) => {
        if (url.includes("/api/v1/pools") && !url.includes("/pools/")) {
          return Promise.resolve({
            ok: true,
            json: () => Promise.resolve(mockApiResponses.pools),
          });
        }

        if (url.includes("/api/v1/positions/")) {
          return Promise.resolve({
            ok: false,
            status: 500,
            json: () => Promise.resolve({ error: "Server error" }),
          });
        }

        return Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ error: "Not found" }),
        });
      });

      // Mock connected wallet
      mockFreighter.isConnected.mockResolvedValue(true);
      mockFreighter.getPublicKey.mockResolvedValue(
        "GCKFBEIYTKP6RCZX6LROC2CGQEWD5LOCPQ5YZKADZMAV6UAHBCSI6JGU"
      );

      render(<App />, { wrapper: Wrapper });

      // Pools should load successfully
      await waitFor(() => {
        expect(screen.getByText("USDC-XLM-001")).toBeInTheDocument();
      });

      // Positions should show error state
      await waitFor(() => {
        expect(
          screen.getByText("Failed to load positions")
        ).toBeInTheDocument();
      });

      // User should still be able to interact with pools
      const poolLink = screen.getByText("USDC-XLM-001");
      fireEvent.click(poolLink);

      await waitFor(() => {
        expect(screen.getByText("Pool Details")).toBeInTheDocument();
      });
    });
  });
});
