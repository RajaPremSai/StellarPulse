import React, { useState, useEffect } from "react";
import { X, AlertCircle, TrendingUp, Clock, DollarSign } from "lucide-react";
import { PoolData } from "../types";
import { useWallet } from "../contexts/WalletContext";
import { walletService } from "../utils/walletService";
import DynamicRewardCalculator from "../utils/rewardCalculator";
import {
  formatCurrency,
  formatPercentage,
  formatAssetPair,
} from "../utils/format";
import toast from "react-hot-toast";

interface AddLiquidityModalProps {
  pool: PoolData;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const AddLiquidityModal: React.FC<AddLiquidityModalProps> = ({
  pool,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const { isConnected, publicKey, signAndSubmit } = useWallet();
  const [amount, setAmount] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [balance, setBalance] = useState("0");
  const [estimatedRewards, setEstimatedRewards] = useState({
    dailyRewards: 0,
    monthlyRewards: 0,
    yearlyRewards: 0,
    effectiveAPY: 0,
  });

  // Get user balance for the primary asset
  useEffect(() => {
    const fetchBalance = async () => {
      if (publicKey && pool.assetPair.assetACode) {
        try {
          const assetBalance = await walletService.getAssetBalance(
            publicKey,
            pool.assetPair.assetACode,
            pool.assetPair.assetAIssuer
          );
          setBalance(assetBalance);
        } catch (error) {
          console.error("Error fetching balance:", error);
        }
      }
    };

    if (isOpen) {
      fetchBalance();
    }
  }, [isOpen, publicKey, pool]);

  // Calculate estimated rewards
  useEffect(() => {
    if (amount && parseFloat(amount) > 0) {
      const amountNum = parseFloat(amount);
      const baseAPY = pool.currentAPY / 100; // Convert percentage to decimal

      // Calculate time-weighted bonuses (simplified)
      const timeBonus30Days = 0.15; // 15% bonus after 30 days
      const timeBonus60Days = 0.25; // 25% bonus after 60 days
      const timeBonus90Days = 0.35; // 35% bonus after 90+ days (includes stability)

      // Effective APY with time bonuses
      const effectiveAPY30 = baseAPY * (1 + timeBonus30Days);
      const effectiveAPY60 = baseAPY * (1 + timeBonus60Days);
      const effectiveAPY90 = baseAPY * (1 + timeBonus90Days);

      // Use 90-day APY for projections (maximum potential)
      const effectiveAPY = effectiveAPY90;

      const dailyRewards = (amountNum * effectiveAPY) / 365;
      const monthlyRewards = dailyRewards * 30;
      const yearlyRewards = amountNum * effectiveAPY;

      setEstimatedRewards({
        dailyRewards,
        monthlyRewards,
        yearlyRewards,
        effectiveAPY: effectiveAPY * 100, // Convert back to percentage
      });
    } else {
      setEstimatedRewards({
        dailyRewards: 0,
        monthlyRewards: 0,
        yearlyRewards: 0,
        effectiveAPY: 0,
      });
    }
  }, [amount, pool.currentAPY]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!isConnected || !publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    if (!amount || parseFloat(amount) <= 0) {
      toast.error("Please enter a valid amount");
      return;
    }

    if (parseFloat(amount) > parseFloat(balance)) {
      toast.error("Insufficient balance");
      return;
    }

    setIsSubmitting(true);

    try {
      // Build add liquidity transaction
      const xdr = await walletService.buildAddLiquidityTransaction(
        publicKey,
        pool.id,
        amount,
        pool.assetPair.assetACode,
        pool.assetPair.assetAIssuer
      );

      // Sign and submit transaction
      const result = await signAndSubmit(xdr);

      if (result.success) {
        // Add position to dynamic reward calculator
        if (publicKey) {
          DynamicRewardCalculator.addLiquidityPosition(
            publicKey,
            pool.id,
            parseFloat(amount),
            pool.assetPair.assetACode,
            pool.currentAPY
          );

          console.log("✅ Position added to reward calculator");
        }

        toast.success(
          `🎉 Successfully added ${amount} ${
            pool.assetPair.assetACode
          } to ${formatAssetPair(
            pool.assetPair.assetACode,
            pool.assetPair.assetBCode
          )} pool! Transaction hash: ${result.hash?.substring(0, 8)}...`
        );
        onSuccess();
        onClose();
        setAmount("");
      } else {
        toast.error("Transaction failed. Please try again.");
      }
    } catch (error: any) {
      console.error("Add liquidity failed:", error);

      // Show specific error messages
      if (error.code === "USER_DECLINED") {
        toast.error("Transaction cancelled by user");
      } else if (error.code === "ACCOUNT_NOT_FUNDED") {
        toast.error(
          "Account not found on Stellar network. Please fund your account first."
        );
      } else if (error.code === "TRANSACTION_BUILD_FAILED") {
        toast.error(`Failed to build transaction: ${error.message}`);
      } else if (error.code === "TRANSACTION_FAILED") {
        toast.error(`Transaction failed: ${error.message}`);
      } else {
        toast.error(
          error.message || "Failed to add liquidity. Check console for details."
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleMaxClick = () => {
    // Leave a small amount for transaction fees
    const maxAmount = Math.max(0, parseFloat(balance) - 1);
    setAmount(maxAmount.toString());
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <h2 className="text-xl font-semibold text-gray-900">Add Liquidity</h2>
          <button
            onClick={onClose}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        {/* Pool Info */}
        <div className="p-6 border-b border-gray-200 bg-stellar-50">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 bg-stellar-100 rounded-full flex items-center justify-center">
              <span className="text-stellar-700 font-semibold">
                {pool.assetPair.assetACode.charAt(0)}
                {pool.assetPair.assetBCode.charAt(0)}
              </span>
            </div>
            <div>
              <h3 className="font-semibold text-gray-900">
                {formatAssetPair(
                  pool.assetPair.assetACode,
                  pool.assetPair.assetBCode
                )}{" "}
                Pool
              </h3>
              <p className="text-sm text-gray-600">
                Current APY: {formatPercentage(pool.currentAPY)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 text-sm">
            <div>
              <p className="text-gray-600">Health Score</p>
              <p className="font-semibold text-gray-900">
                {(pool.healthScore / 100).toFixed(1)}/100
              </p>
            </div>
            <div>
              <p className="text-gray-600">Total Liquidity</p>
              <p className="font-semibold text-gray-900">
                {formatCurrency(pool.liquidityDepth)}
              </p>
            </div>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6">
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Amount ({pool.assetPair.assetACode})
            </label>
            <div className="relative">
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                step="0.01"
                min="0"
                max={balance}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-stellar-500 focus:border-stellar-500 text-lg"
                disabled={isSubmitting}
              />
              <button
                type="button"
                onClick={handleMaxClick}
                className="absolute right-3 top-1/2 transform -translate-y-1/2 px-2 py-1 text-xs font-medium text-stellar-600 hover:text-stellar-700 bg-stellar-50 hover:bg-stellar-100 rounded transition-colors"
              >
                MAX
              </button>
            </div>
            <div className="flex justify-between text-sm text-gray-500 mt-1">
              <span>
                Available: {formatCurrency(parseFloat(balance))}{" "}
                {pool.assetPair.assetACode}
              </span>
              {amount && (
                <span>≈ ${(parseFloat(amount) * 1).toFixed(2)} USD</span>
              )}
            </div>
          </div>

          {/* Estimated Rewards */}
          {amount && parseFloat(amount) > 0 && (
            <div className="mb-6 p-4 bg-liquidity-50 rounded-lg border border-liquidity-200">
              <h4 className="font-semibold text-liquidity-900 mb-3 flex items-center gap-2">
                <TrendingUp className="h-4 w-4" />
                Estimated Rewards
              </h4>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-liquidity-700">Daily</p>
                  <p className="font-semibold text-liquidity-900">
                    {formatCurrency(estimatedRewards.dailyRewards)}
                  </p>
                </div>
                <div>
                  <p className="text-liquidity-700">Monthly</p>
                  <p className="font-semibold text-liquidity-900">
                    {formatCurrency(estimatedRewards.monthlyRewards)}
                  </p>
                </div>
                <div>
                  <p className="text-liquidity-700">Yearly</p>
                  <p className="font-semibold text-liquidity-900">
                    {formatCurrency(estimatedRewards.yearlyRewards)}
                  </p>
                </div>
                <div>
                  <p className="text-liquidity-700">Effective APY</p>
                  <p className="font-semibold text-liquidity-900">
                    {formatPercentage(estimatedRewards.effectiveAPY)}
                  </p>
                </div>
              </div>

              <div className="mt-3 p-3 bg-yellow-50 border border-yellow-200 rounded-lg">
                <div className="flex items-start gap-2">
                  <Clock className="h-4 w-4 text-yellow-600 mt-0.5" />
                  <div className="text-xs text-yellow-800">
                    <p className="font-medium mb-1">Time Bonuses:</p>
                    <p>• 30 days: +15% bonus</p>
                    <p>• 60 days: +25% bonus</p>
                    <p>• 90+ days: +35% bonus + stability rewards</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Warning */}
          <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-lg">
            <div className="flex items-start gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5" />
              <div className="text-sm text-amber-800">
                <p className="font-medium mb-1">Important:</p>
                <p>
                  Early withdrawal (before 30 days) incurs penalties. Hold for
                  90+ days to maximize rewards and avoid mercenary penalties.
                </p>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={
              isSubmitting ||
              !amount ||
              parseFloat(amount) <= 0 ||
              parseFloat(amount) > parseFloat(balance)
            }
            className="w-full py-3 px-4 bg-stellar-600 text-white font-medium rounded-lg hover:bg-stellar-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors flex items-center justify-center gap-2"
          >
            {isSubmitting ? (
              <>
                <div className="animate-spin rounded-full h-4 w-4 border-2 border-white border-t-transparent"></div>
                Adding Liquidity...
              </>
            ) : (
              <>
                <DollarSign className="h-4 w-4" />
                Add Liquidity
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default AddLiquidityModal;
