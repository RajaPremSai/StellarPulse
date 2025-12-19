import { describe, it, expect } from "vitest";
import { walletService } from "../utils/walletService";

describe("Wallet Service", () => {
  it("should create wallet service instance", () => {
    expect(walletService).toBeDefined();
  });

  it("should check if Freighter is installed", async () => {
    const result = await walletService.isFreighterInstalled();
    expect(typeof result).toBe("boolean");
  });

  it("should get mock balances", async () => {
    const balances = await walletService.getBalances("mock-public-key");
    expect(Array.isArray(balances)).toBe(true);
    expect(balances.length).toBeGreaterThan(0);
    expect(balances[0]).toHaveProperty("assetCode");
    expect(balances[0]).toHaveProperty("balance");
  });

  it("should build claim rewards transaction", async () => {
    const xdr = await walletService.buildClaimRewardsTransaction(
      "mock-public-key",
      "mock-contract",
      "100",
      "USDC"
    );
    expect(typeof xdr).toBe("string");
  });

  it("should sign and submit transaction", async () => {
    const result = await walletService.signAndSubmitTransaction("mock-xdr");
    expect(result).toHaveProperty("hash");
    expect(result).toHaveProperty("success");
    expect(result.success).toBe(true);
  });
});
