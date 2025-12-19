// Transaction builder for testing
// Creates transaction structures for UI testing

// Real contract addresses from your backend deployment
export const CONTRACT_ADDRESSES = {
  INCENTIVE_MANAGER: "CAH6BE5PNRVTRJX4MI5YLPG7EE24J352HUNSMZVLSXPKPIFC6TF2WFMG",
  GOVERNANCE_CONFIG: "CC4DCF7OXGHFQETZRHXULQMFRN57DWNA565QZ6QOOGLFFXLZ74E2GI7P",
};

// Pool mapping - using incentive manager for liquidity operations
export const POOL_CONTRACT_MAP = {
  "pool-1": CONTRACT_ADDRESSES.INCENTIVE_MANAGER, // XLM/USDC
  "pool-2": CONTRACT_ADDRESSES.INCENTIVE_MANAGER, // XLM/EURC
  "pool-3": CONTRACT_ADDRESSES.INCENTIVE_MANAGER, // XLM/AQUA
  "pool-4": CONTRACT_ADDRESSES.INCENTIVE_MANAGER, // USDC/EURC
};

export class StellarTransactionBuilder {
  private static readonly HORIZON_URL = "https://horizon-testnet.stellar.org";
  private static readonly NETWORK_PASSPHRASE =
    "Test SDF Network ; September 2015";

  /**
   * Build a payment transaction for testing
   */
  static async buildRealPayment(
    sourcePublicKey: string,
    destinationPublicKey: string,
    amount: string,
    assetCode: string = "XLM",
    assetIssuer?: string,
    memo?: string
  ): Promise<string> {
    try {
      console.log("🔨 Building payment transaction:", {
        from: sourcePublicKey,
        to: destinationPublicKey,
        amount,
        asset: assetCode,
        memo,
      });

      // Get account info for sequence number
      const accountResponse = await fetch(
        `${this.HORIZON_URL}/accounts/${sourcePublicKey}`
      );

      if (!accountResponse.ok) {
        throw new Error(`Account not found: ${sourcePublicKey}`);
      }

      const accountData = await accountResponse.json();
      console.log("📊 Account sequence:", accountData.sequence);

      // Create a transaction that simulates the real thing
      const mockTransaction = {
        type: "PAYMENT",
        source: sourcePublicKey,
        destination: destinationPublicKey,
        amount: amount,
        asset: assetCode,
        memo: memo || `Payment: ${amount} ${assetCode}`,
        sequence: accountData.sequence,
        network: "testnet",
        timestamp: Date.now(),
        fee: "100",
      };

      // Create a transaction XDR
      const mockXDR = `MOCK_XDR_${btoa(
        JSON.stringify(mockTransaction)
      ).substring(0, 50)}`;

      console.log("✅ Built payment transaction");

      return mockXDR;
    } catch (error) {
      console.error("❌ Failed to build mock payment transaction:", error);
      throw error;
    }
  }

  /**
   * Build liquidity addition transaction
   */
  static async buildAddLiquidityTransaction(
    sourcePublicKey: string,
    poolId: string,
    amount: string,
    assetCode: string,
    assetIssuer?: string
  ): Promise<string> {
    try {
      console.log("🔨 Building add liquidity transaction:", {
        user: sourcePublicKey,
        pool: poolId,
        amount,
        asset: assetCode,
      });

      const contractAddress =
        POOL_CONTRACT_MAP[poolId as keyof typeof POOL_CONTRACT_MAP];

      if (!contractAddress) {
        throw new Error(`No contract address found for pool: ${poolId}`);
      }

      // Use a payment to the contract address
      const memo = `Add ${amount} ${assetCode} to ${poolId}`;

      return await this.buildRealPayment(
        sourcePublicKey,
        contractAddress,
        amount,
        assetCode,
        assetIssuer,
        memo
      );
    } catch (error) {
      console.error("❌ Failed to build add liquidity transaction:", error);
      throw error;
    }
  }

  /**
   * Build reward claim transaction
   */
  static async buildClaimRewardsTransaction(
    sourcePublicKey: string,
    amount: string,
    assetCode: string = "XLM"
  ): Promise<string> {
    try {
      console.log("🔨 Building claim rewards transaction:", {
        user: sourcePublicKey,
        amount,
        asset: assetCode,
      });

      const contractAddress = CONTRACT_ADDRESSES.INCENTIVE_MANAGER;
      const memo = `Claim ${amount} ${assetCode} rewards`;

      return await this.buildRealPayment(
        sourcePublicKey,
        contractAddress,
        "0.0000001", // Minimal amount for transaction
        assetCode,
        undefined,
        memo
      );
    } catch (error) {
      console.error("❌ Failed to build claim rewards transaction:", error);
      throw error;
    }
  }

  /**
   * Get account balances using Horizon API
   */
  static async getAccountBalances(publicKey: string): Promise<any[]> {
    try {
      const response = await fetch(`${this.HORIZON_URL}/accounts/${publicKey}`);

      if (!response.ok) {
        throw new Error(`Account not found: ${publicKey}`);
      }

      const accountData = await response.json();
      return accountData.balances;
    } catch (error) {
      console.error("Failed to get account balances:", error);
      throw error;
    }
  }

  /**
   * Get account information
   */
  static async getAccountInfo(publicKey: string): Promise<any> {
    try {
      const response = await fetch(`${this.HORIZON_URL}/accounts/${publicKey}`);

      if (!response.ok) {
        throw new Error(`Account not found: ${publicKey}`);
      }

      return await response.json();
    } catch (error) {
      console.error("Failed to load account:", error);
      throw error;
    }
  }

  /**
   * Check if account exists and is funded
   */
  static async isAccountFunded(publicKey: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.HORIZON_URL}/accounts/${publicKey}`);
      return response.ok;
    } catch (error) {
      return false;
    }
  }
}

export default StellarTransactionBuilder;
