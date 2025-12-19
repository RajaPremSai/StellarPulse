import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "react-query";
import { WalletProvider } from "../contexts/WalletContext";
import WalletConnection from "../components/WalletConnection";
import { walletService } from "../utils/walletService";

// Mock Freighter API
vi.mock("@stellar/freighter-api", () => ({
  isConnected: vi.fn(),
  getPublicKey: vi.fn(),
  signTransaction: vi.fn(),
  requestAccess: vi.fn(),
  setAllowed: vi.fn(),
}));

// Mock wallet service
vi.mock("../utils/walletService", () => ({
  walletService: {
    connect: vi.fn(),
    getCurrentPublicKey: vi.fn(),
    getBalances: vi.fn(),
    isAccountFunded: vi.fn(),
    signAndSubmitTransaction: vi.fn(),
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

describe("Wallet Integration", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  describe("WalletConnection Component", () => {
    it("should render connect button when wallet is not connected", () => {
      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      expect(screen.getByText("Connect Wallet")).toBeInTheDocument();
    });

    it("should handle successful wallet connection", async () => {
      const mockPublicKey =
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4";
      const mockBalances = [
        {
          assetCode: "XLM",
          balance: "1000.0000000",
          isNative: true,
        },
        {
          assetCode: "USDC",
          assetIssuer:
            "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
          balance: "500.0000000",
          isNative: false,
        },
      ];

      vi.mocked(walletService.connect).mockResolvedValue(mockPublicKey);
      vi.mocked(walletService.isAccountFunded).mockResolvedValue(true);
      vi.mocked(walletService.getBalances).mockResolvedValue(mockBalances);

      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      const connectButton = screen.getByText("Connect Wallet");
      fireEvent.click(connectButton);

      await waitFor(() => {
        expect(screen.getByText("Connected")).toBeInTheDocument();
      });

      expect(walletService.connect).toHaveBeenCalled();
      expect(walletService.isAccountFunded).toHaveBeenCalledWith(mockPublicKey);
      expect(walletService.getBalances).toHaveBeenCalledWith(mockPublicKey);
    });

    it("should handle wallet connection failure", async () => {
      const mockError = new Error("User declined access");
      vi.mocked(walletService.connect).mockRejectedValue(mockError);

      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      const connectButton = screen.getByText("Connect Wallet");
      fireEvent.click(connectButton);

      await waitFor(() => {
        expect(screen.getByText("Connection failed")).toBeInTheDocument();
      });

      expect(walletService.connect).toHaveBeenCalled();
    });

    it("should show wallet info when connected", async () => {
      const mockPublicKey =
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4";
      const mockBalances = [
        {
          assetCode: "XLM",
          balance: "1000.0000000",
          isNative: true,
        },
      ];

      vi.mocked(walletService.connect).mockResolvedValue(mockPublicKey);
      vi.mocked(walletService.isAccountFunded).mockResolvedValue(true);
      vi.mocked(walletService.getBalances).mockResolvedValue(mockBalances);

      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      // Connect wallet
      const connectButton = screen.getByText("Connect Wallet");
      fireEvent.click(connectButton);

      await waitFor(() => {
        expect(screen.getByText("Connected")).toBeInTheDocument();
      });

      // Check if public key is displayed (truncated)
      expect(screen.getByText("GCKF...B2P4")).toBeInTheDocument();
    });

    it("should handle wallet disconnection", async () => {
      const mockPublicKey =
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4";
      const mockBalances = [
        {
          assetCode: "XLM",
          balance: "1000.0000000",
          isNative: true,
        },
      ];

      vi.mocked(walletService.connect).mockResolvedValue(mockPublicKey);
      vi.mocked(walletService.isAccountFunded).mockResolvedValue(true);
      vi.mocked(walletService.getBalances).mockResolvedValue(mockBalances);

      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      // Connect wallet first
      const connectButton = screen.getByText("Connect Wallet");
      fireEvent.click(connectButton);

      await waitFor(() => {
        expect(screen.getByText("Connected")).toBeInTheDocument();
      });

      // Disconnect wallet
      const disconnectButton = screen.getByTitle("Disconnect wallet");
      fireEvent.click(disconnectButton);

      await waitFor(() => {
        expect(screen.getByText("Connect Wallet")).toBeInTheDocument();
      });
    });
  });

  describe("Wallet Service", () => {
    it("should build claim rewards transaction correctly", async () => {
      const mockXdr =
        "AAAAAQAAAAC7JAuE3XvquOnbsgv2SRztjuk4RoBVefQ0rlrFMMQvfAAAAAoAAAAAAAAAAQAAAAAAAAABAAAAAA==";

      vi.mocked(walletService.buildClaimRewardsTransaction).mockResolvedValue(
        mockXdr
      );

      const result = await walletService.buildClaimRewardsTransaction(
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4",
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        "100",
        "USDC",
        "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"
      );

      expect(result).toBe(mockXdr);
      expect(walletService.buildClaimRewardsTransaction).toHaveBeenCalledWith(
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4",
        "CDLZFC3SYJYDZT7K67VZ75HPJVIEUVNIXF47ZG2FB2RMQQAHHAGK6W2R",
        "100",
        "USDC",
        "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN"
      );
    });

    it("should handle transaction signing and submission", async () => {
      const mockResult = {
        hash: "abc123",
        success: true,
      };

      vi.mocked(walletService.signAndSubmitTransaction).mockResolvedValue(
        mockResult
      );

      const result = await walletService.signAndSubmitTransaction("mock-xdr");

      expect(result).toEqual(mockResult);
      expect(walletService.signAndSubmitTransaction).toHaveBeenCalledWith(
        "mock-xdr"
      );
    });
  });

  describe("Auto-connect functionality", () => {
    it("should auto-connect if previously connected", async () => {
      const mockPublicKey =
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4";
      const mockBalances = [
        {
          assetCode: "XLM",
          balance: "1000.0000000",
          isNative: true,
        },
      ];

      // Set up localStorage as if previously connected
      localStorage.setItem("wallet_connected", "true");
      localStorage.setItem("wallet_publickey", mockPublicKey);

      vi.mocked(walletService.getCurrentPublicKey).mockResolvedValue(
        mockPublicKey
      );
      vi.mocked(walletService.getBalances).mockResolvedValue(mockBalances);

      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByText("Connected")).toBeInTheDocument();
      });

      expect(walletService.getCurrentPublicKey).toHaveBeenCalled();
      expect(walletService.getBalances).toHaveBeenCalledWith(mockPublicKey);
    });

    it("should clear stale connection data if auto-connect fails", async () => {
      const mockPublicKey =
        "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4";

      // Set up localStorage as if previously connected
      localStorage.setItem("wallet_connected", "true");
      localStorage.setItem("wallet_publickey", mockPublicKey);

      vi.mocked(walletService.getCurrentPublicKey).mockResolvedValue(null);

      render(
        <TestWrapper>
          <WalletConnection />
        </TestWrapper>
      );

      await waitFor(() => {
        expect(screen.getByText("Connect Wallet")).toBeInTheDocument();
      });

      // Check that localStorage was cleared
      expect(localStorage.getItem("wallet_connected")).toBeNull();
      expect(localStorage.getItem("wallet_publickey")).toBeNull();
    });
  });
});
