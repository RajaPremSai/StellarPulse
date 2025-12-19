import { useState } from "react";
import { useWallet } from "../contexts/WalletContext";
import { walletService, WalletError } from "../utils/walletService";
import toast from "react-hot-toast";

interface ClaimRewardsParams {
  contractAddress: string;
  amount: string;
  assetCode: string;
  assetIssuer?: string;
}

interface UseRewardClaimingReturn {
  isClaimingRewards: boolean;
  claimRewards: (params: ClaimRewardsParams) => Promise<boolean>;
  claimError: string | null;
}

export const useRewardClaiming = (): UseRewardClaimingReturn => {
  const { isConnected, publicKey, signAndSubmit } = useWallet();
  const [isClaimingRewards, setIsClaimingRewards] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);

  const claimRewards = async (params: ClaimRewardsParams): Promise<boolean> => {
    if (!isConnected || !publicKey) {
      toast.error("Please connect your wallet first");
      return false;
    }

    setIsClaimingRewards(true);
    setClaimError(null);

    try {
      // Build the claim rewards transaction
      const xdr = await walletService.buildClaimRewardsTransaction(
        publicKey,
        params.contractAddress,
        params.amount,
        params.assetCode,
        params.assetIssuer
      );

      // Sign and submit the transaction
      const result = await signAndSubmit(xdr);

      if (result.success) {
        // Simulate the actual reward transfer
        const transferSuccess = await walletService.simulateRewardTransfer(
          publicKey,
          params.amount,
          params.assetCode
        );

        if (transferSuccess) {
          toast.success(
            `Successfully claimed ${params.amount} ${params.assetCode}! Check your wallet balance.`
          );
          return true;
        } else {
          toast.error("Transaction succeeded but reward transfer failed");
          return false;
        }
      } else {
        setClaimError("Transaction failed");
        return false;
      }
    } catch (error) {
      const walletError = error as WalletError;
      setClaimError(walletError.message);

      // Don't show toast here as the wallet context already handles it
      console.error("Claim rewards failed:", error);
      return false;
    } finally {
      setIsClaimingRewards(false);
    }
  };

  return {
    isClaimingRewards,
    claimRewards,
    claimError,
  };
};
