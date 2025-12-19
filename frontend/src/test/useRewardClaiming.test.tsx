import { describe, it, expect, vi, beforeEach } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "react-query";
import { WalletProvider } from "../contexts/WalletContext";
import { useRewardClaiming } from "../hooks/useRewardClaiming";
import { walletService } from "../utils/walletService";

// Mock wallet service
vi.mock("../utils/walletService", () => ({
  walletService: {
    buildClaimRewardsTransaction: vi.fn(),
  },
  WalletError: class WalletError extends Error {
    constructor(public code: string, message: string, public details?: any) {
      super(message);
      this.name = "WalletError";
    }
  },
}));

// Mock react-hot-toast
vi.mock("react-hot-toast", () => ({
  default: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

// Mock wallet context
const mockWalletContext = {
  isConnected: true,
  publicKey: "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4",
  signAndSubmit: vi.fn(),
  isLoading: false,
  error: null,
  balances: [],
  connect: vi.fn(),
  disconnect: vi.fn(),
  refreshBalances: vi.fn(),
};

vi.mock("../contexts/WalletContext", () => ({
  useWallet: () => mockWalletContext,
  WalletProvider: ({ children }: { children: React.ReactNode }) => children,
}));

const TestWrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return (
    <QueryClientProvider client={queryClient}>
      <WalletProvider>{children}</WalletProvider>
    </QueryClientProvider>
  );
};

describe("useRewardClaiming Hook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("should initialize with correct default values", () => {
    const { result } = renderHook(() => useRewardClaiming(), {
      wrapper: TestWrapper,
    });

    expect(result.current.isClaimingRewards).toBe(false);
    expect(result.current.claimError).toBe(null);
    expect(typeof result.current.claimRewards).toBe("function");
  });

  it("should handle successful reward claiming", async () => {
    const mockXdr =
      "AAAAAQAAAAC7JAuE3XvquOnbsgv2SRztjuk4RoBVefQ0rlrFMMQvfAAAAAoAAAAAAAAAAQAAAAAAAAABAAAAAA==";
    const mockResult = { hash: "abc123", success: true };

    vi.mocked(walletService.buildClaimRewardsTransaction).mockResolvedValue(
      mockXdr
    );
    mockWalletContext.signAndSubmit.mockResolvedValue(mockResult);

    const { result } = renderHook(() => useRewardClaiming(), {
      wrapper: TestWrapper,
    });

    let claimResult: boolean;

    await act(async () => {
      claimResult = await result.current.claimRewards({
        contractAddress:
          "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        amount: "100",
        assetCode: "USDC",
        assetIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      });
    });

    expect(claimResult!).toBe(true);
    expect(result.current.isClaimingRewards).toBe(false);
    expect(result.current.claimError).toBe(null);
    expect(walletService.buildClaimRewardsTransaction).toHaveBeenCalledWith(
      "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4",
      "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
      "100",
      "USDC",
      "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"
    );
    expect(mockWalletContext.signAndSubmit).toHaveBeenCalledWith(mockXdr);
  });

  it("should handle failed reward claiming", async () => {
    const mockXdr =
      "AAAAAQAAAAC7JAuE3XvquOnbsgv2SRztjuk4RoBVefQ0rlrFMMQvfAAAAAoAAAAAAAAAAQAAAAAAAAABAAAAAA==";
    const mockResult = { hash: "abc123", success: false };

    vi.mocked(walletService.buildClaimRewardsTransaction).mockResolvedValue(
      mockXdr
    );
    mockWalletContext.signAndSubmit.mockResolvedValue(mockResult);

    const { result } = renderHook(() => useRewardClaiming(), {
      wrapper: TestWrapper,
    });

    let claimResult: boolean;

    await act(async () => {
      claimResult = await result.current.claimRewards({
        contractAddress:
          "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        amount: "100",
        assetCode: "USDC",
        assetIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      });
    });

    expect(claimResult!).toBe(false);
    expect(result.current.isClaimingRewards).toBe(false);
    expect(result.current.claimError).toBe("Transaction failed");
  });

  it("should handle wallet not connected", async () => {
    // Mock wallet as not connected
    const disconnectedWalletContext = {
      ...mockWalletContext,
      isConnected: false,
      publicKey: null,
    };

    vi.mocked(require("../contexts/WalletContext").useWallet).mockReturnValue(
      disconnectedWalletContext
    );

    const { result } = renderHook(() => useRewardClaiming(), {
      wrapper: TestWrapper,
    });

    let claimResult: boolean;

    await act(async () => {
      claimResult = await result.current.claimRewards({
        contractAddress:
          "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        amount: "100",
        assetCode: "USDC",
        assetIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      });
    });

    expect(claimResult!).toBe(false);
    expect(walletService.buildClaimRewardsTransaction).not.toHaveBeenCalled();
  });

  it("should handle transaction building error", async () => {
    const mockError = new Error("Failed to build transaction");
    vi.mocked(walletService.buildClaimRewardsTransaction).mockRejectedValue(
      mockError
    );

    const { result } = renderHook(() => useRewardClaiming(), {
      wrapper: TestWrapper,
    });

    let claimResult: boolean;

    await act(async () => {
      claimResult = await result.current.claimRewards({
        contractAddress:
          "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        amount: "100",
        assetCode: "USDC",
        assetIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      });
    });

    expect(claimResult!).toBe(false);
    expect(result.current.isClaimingRewards).toBe(false);
    expect(result.current.claimError).toBe("Failed to build transaction");
  });

  it("should set loading state during claim process", async () => {
    const mockXdr =
      "AAAAAQAAAAC7JAuE3XvquOnbsgv2SRztjuk4RoBVefQ0rlrFMMQvfAAAAAoAAAAAAAAAAQAAAAAAAAABAAAAAA==";
    const mockResult = { hash: "abc123", success: true };

    // Create a promise that we can control
    let resolveTransaction: (value: any) => void;
    const transactionPromise = new Promise((resolve) => {
      resolveTransaction = resolve;
    });

    vi.mocked(walletService.buildClaimRewardsTransaction).mockResolvedValue(
      mockXdr
    );
    mockWalletContext.signAndSubmit.mockReturnValue(transactionPromise);

    const { result } = renderHook(() => useRewardClaiming(), {
      wrapper: TestWrapper,
    });

    // Start the claim process
    act(() => {
      result.current.claimRewards({
        contractAddress:
          "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        amount: "100",
        assetCode: "USDC",
        assetIssuer: "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
      });
    });

    // Check that loading state is true
    expect(result.current.isClaimingRewards).toBe(true);

    // Resolve the transaction
    await act(async () => {
      resolveTransaction!(mockResult);
    });

    // Check that loading state is false
    expect(result.current.isClaimingRewards).toBe(false);
  });
});
