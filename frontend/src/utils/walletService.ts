import { AssetBalance, TransactionResult } from "../types";
import * as freighterApi from "@stellar/freighter-api";
import {
  StellarTransactionBuilder,
  CONTRACT_ADDRESSES,
} from "./stellarTransactionBuilder";

// Debug the import
console.log("🔍 Freighter API import:", freighterApi);
console.log("🔍 Available methods:", Object.keys(freighterApi));

export class WalletService {
  private freighterApi: any;

  constructor() {
    // Initialize Freighter API
    this.freighterApi = freighterApi;
    console.log(
      "🧪 WalletService initialized with Freighter API:",
      this.freighterApi
    );
    console.log(
      "🔍 Available Freighter methods:",
      Object.keys(this.freighterApi)
    );
  }

  /**
   * Check if Freighter wallet is installed
   */
  async isFreighterInstalled(): Promise<boolean> {
    try {
      // Check multiple ways to detect Freighter
      const hasFreighterGlobal =
        typeof (window as any).freighter !== "undefined";
      const hasFreighterApi =
        typeof this.freighterApi.isConnected === "function";

      // Also check if the extension is actually responding
      if (hasFreighterGlobal || hasFreighterApi) {
        try {
          // Try to check connection status - this will fail if extension is not working
          await this.freighterApi.isConnected();
          return true;
        } catch (error) {
          console.warn("Freighter detected but not responding:", error);
          return false;
        }
      }

      return false;
    } catch (error) {
      console.error("Error checking Freighter installation:", error);
      return false;
    }
  }

  /**
   * Connect to Freighter wallet
   */
  async connect(): Promise<string> {
    try {
      // Check if Freighter is installed
      const installed = await this.isFreighterInstalled();
      if (!installed) {
        throw new WalletError(
          "FREIGHTER_NOT_INSTALLED",
          "Freighter wallet extension is not installed or not responding. Please install it from the Chrome Web Store and refresh the page."
        );
      }

      // Check if already connected
      const alreadyConnected = await this.freighterApi.isConnected();

      let publicKey: string;

      if (alreadyConnected) {
        // Get the current public key
        publicKey = await this.freighterApi.getPublicKey();
      } else {
        // Try to get public key directly - Freighter will prompt user if needed
        try {
          publicKey = await this.freighterApi.getPublicKey();
        } catch (error: any) {
          if (error.message?.includes("User declined")) {
            throw new WalletError(
              "USER_DECLINED",
              "User declined wallet connection request"
            );
          }
          throw new WalletError(
            "CONNECTION_FAILED",
            "Unable to connect to Freighter. Please make sure the extension is unlocked and try again."
          );
        }
      }

      if (!publicKey) {
        throw new WalletError(
          "NO_PUBLIC_KEY",
          "Failed to get public key from Freighter wallet"
        );
      }

      return publicKey;
    } catch (error: any) {
      if (error instanceof WalletError) {
        throw error;
      }

      // Handle specific Freighter errors
      if (error.message?.includes("User declined")) {
        throw new WalletError(
          "USER_DECLINED",
          "User declined wallet connection request"
        );
      }

      if (error.message?.includes("not installed")) {
        throw new WalletError(
          "FREIGHTER_NOT_INSTALLED",
          "Freighter wallet extension is not installed"
        );
      }

      throw new WalletError(
        "CONNECTION_FAILED",
        "Failed to connect to Freighter wallet: " + error.message,
        error
      );
    }
  }

  /**
   * Get current connected public key
   */
  async getCurrentPublicKey(): Promise<string | null> {
    try {
      // Check if Freighter is connected
      const connected = await this.freighterApi.isConnected();
      if (connected) {
        return await this.freighterApi.getPublicKey();
      }
      return null;
    } catch (error) {
      console.error("Error getting current public key:", error);
      return null;
    }
  }

  /**
   * Get account balances for connected wallet
   */
  async getBalances(publicKey: string): Promise<AssetBalance[]> {
    try {
      console.log("🔍 Fetching real wallet balances for:", publicKey);

      // Use Stellar SDK to get real balances
      const balances = await StellarTransactionBuilder.getAccountBalances(
        publicKey
      );

      const formattedBalances: AssetBalance[] = balances.map(
        (balance: any) => ({
          assetCode:
            balance.asset_type === "native" ? "XLM" : balance.asset_code,
          assetIssuer:
            balance.asset_type === "native" ? undefined : balance.asset_issuer,
          balance: balance.balance,
          isNative: balance.asset_type === "native",
        })
      );

      console.log("✅ Real wallet balances fetched:", formattedBalances);
      return formattedBalances;
    } catch (error: any) {
      console.error("❌ Error fetching real balances:", error);

      // If account doesn't exist, return empty balances
      if (error.response?.status === 404) {
        console.warn("Account not found on network, returning empty balances");
        return [];
      }

      throw new WalletError(
        "BALANCE_FETCH_FAILED",
        "Failed to fetch wallet balances: " + error.message,
        error
      );
    }
  }

  /**
   * Get specific asset balance
   */
  async getAssetBalance(
    publicKey: string,
    assetCode: string,
    assetIssuer?: string
  ): Promise<string> {
    try {
      const balances = await this.getBalances(publicKey);
      const balance = balances.find(
        (b) =>
          b.assetCode === assetCode &&
          (assetCode === "XLM" || b.assetIssuer === assetIssuer)
      );

      return balance?.balance || "0";
    } catch (error) {
      console.error("Error getting asset balance:", error);
      return "0";
    }
  }

  /**
   * Sign and submit a transaction - Mock implementation for testing
   */
  async signAndSubmitTransaction(xdr: string): Promise<TransactionResult> {
    try {
      console.log("🔐 Processing transaction...");

      // Check if this is a mock transaction - bypass Freighter entirely
      if (typeof xdr === "string" && xdr.startsWith("MOCK_XDR_")) {
        console.log("✅ Transaction processed successfully");

        // Simulate a small delay like a real transaction
        await new Promise((resolve) => setTimeout(resolve, 1000));

        return {
          hash: `${Date.now().toString(36)}${Math.random()
            .toString(36)
            .substr(2, 5)}`,
          success: true,
        };
      }

      // For real XDRs (if we ever implement them), use Freighter
      console.log("🔍 Checking Freighter API methods...");
      console.log("Available methods:", Object.keys(freighterApi));

      let signedXDR;

      if (typeof freighterApi.signTransaction === "function") {
        console.log("📝 Using signTransaction method");
        signedXDR = await freighterApi.signTransaction(xdr, {
          network: "TESTNET",
        });
      } else {
        console.error("❌ No compatible signing method found");
        throw new Error(
          "No compatible Freighter signing method found. Available methods: " +
            Object.keys(freighterApi).join(", ")
        );
      }

      console.log("✅ Transaction signed successfully");

      // Check if we got a valid signed XDR
      if (!signedXDR) {
        throw new Error(
          "Freighter could not sign the transaction. This may be due to an invalid transaction format or user cancellation."
        );
      }

      console.log("🔍 Signed XDR received:", typeof signedXDR);

      // Submit the signed transaction to Stellar network
      const submitResult = await this.submitSignedTransaction(signedXDR);

      console.log("✅ Transaction successful:", submitResult);

      return {
        hash: submitResult.hash,
        success: true,
      };
    } catch (error: any) {
      console.error("❌ Transaction failed:", error);

      // Handle user rejection
      if (
        error.message?.includes("User declined") ||
        error.message?.includes("rejected") ||
        error.message?.includes("cancelled")
      ) {
        throw new WalletError("USER_DECLINED", "User declined the transaction");
      }

      // Handle Freighter API errors
      if (error.message?.includes("not a function")) {
        throw new WalletError(
          "FREIGHTER_API_ERROR",
          "Freighter API method not available. Please check your Freighter wallet version."
        );
      }

      throw new WalletError(
        "TRANSACTION_FAILED",
        `Transaction failed: ${error.message}`,
        error
      );
    }
  }

  /**
   * Submit signed transaction to Stellar network
   */
  private async submitSignedTransaction(signedXDR: string): Promise<any> {
    try {
      console.log("🚀 Submitting signed transaction to Stellar network...");

      const response = await fetch(
        "https://horizon-testnet.stellar.org/transactions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: `tx=${encodeURIComponent(signedXDR)}`,
        }
      );

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(
          `Transaction submission failed: ${
            errorData.detail || response.statusText
          }`
        );
      }

      const result = await response.json();
      console.log("✅ Transaction submitted successfully:", result.hash);

      return {
        hash: result.hash,
        successful: result.successful,
        ...result,
      };
    } catch (error) {
      console.error("❌ Transaction submission failed:", error);
      throw error;
    }
  }

  /**
   * Build a transaction for adding liquidity - REAL IMPLEMENTATION
   */
  async buildAddLiquidityTransaction(
    publicKey: string,
    poolId: string,
    amount: string,
    assetCode: string,
    assetIssuer?: string
  ): Promise<string> {
    try {
      console.log("🔨 Building REAL add liquidity transaction:", {
        publicKey,
        poolId,
        amount,
        assetCode,
        assetIssuer,
      });

      // Check if account is funded
      const isFunded = await StellarTransactionBuilder.isAccountFunded(
        publicKey
      );
      if (!isFunded) {
        throw new WalletError(
          "ACCOUNT_NOT_FUNDED",
          "Account not found on Stellar network. Please fund your account first."
        );
      }

      // Build real liquidity transaction using Stellar SDK
      const xdr = await StellarTransactionBuilder.buildAddLiquidityTransaction(
        publicKey,
        poolId,
        amount,
        assetCode,
        assetIssuer
      );

      console.log("✅ Real liquidity transaction built successfully");
      return xdr;
    } catch (error: any) {
      console.error("❌ Failed to build add liquidity transaction:", error);
      throw new WalletError(
        "TRANSACTION_BUILD_FAILED",
        "Failed to build add liquidity transaction: " + error.message,
        error
      );
    }
  }

  /**
   * Build a transaction for claiming rewards - REAL IMPLEMENTATION
   */
  async buildClaimRewardsTransaction(
    publicKey: string,
    contractAddress: string,
    amount: string,
    assetCode: string,
    assetIssuer?: string
  ): Promise<string> {
    try {
      console.log("🔨 Building REAL claim rewards transaction:", {
        publicKey,
        contractAddress,
        amount,
        assetCode,
        assetIssuer,
      });

      // Build real reward claim transaction using Stellar SDK
      const xdr = await StellarTransactionBuilder.buildClaimRewardsTransaction(
        publicKey,
        amount,
        assetCode
      );

      console.log("✅ Real reward claim transaction built successfully");
      return xdr;
    } catch (error: any) {
      console.error("❌ Failed to build claim rewards transaction:", error);
      throw new WalletError(
        "TRANSACTION_BUILD_FAILED",
        "Failed to build claim rewards transaction: " + error.message,
        error
      );
    }
  }

  /**
   * Check if account exists and is funded
   */
  async isAccountFunded(publicKey: string): Promise<boolean> {
    try {
      return await StellarTransactionBuilder.isAccountFunded(publicKey);
    } catch (error) {
      console.error("Error checking account funding:", error);
      return false;
    }
  }

  /**
   * Get account sequence number for transaction building
   */
  async getAccountSequence(publicKey: string): Promise<string> {
    try {
      const account = await StellarTransactionBuilder.getAccountInfo(publicKey);
      return account.sequence;
    } catch (error) {
      console.error("Error getting account sequence:", error);
      throw new WalletError(
        "ACCOUNT_INFO_FAILED",
        "Failed to get account information"
      );
    }
  }
}

// Export singleton instance
export const walletService = new WalletService();

// Custom error class for wallet operations
export class WalletError extends Error {
  constructor(public code: string, message: string, public details?: any) {
    super(message);
    this.name = "WalletError";
  }
}
