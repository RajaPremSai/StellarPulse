import React, { useState, useEffect } from "react";
import {
  PoolData,
  UserPosition,
  RewardData,
  PoolHealthBreakdown,
} from "../types";
import PoolRankings from "../components/PoolRankings";
import PoolDetailView from "../components/PoolDetailView";
import UserPositions from "../components/UserPositions";
import RewardDisplay from "../components/RewardDisplay";
import AddLiquidityModal from "../components/AddLiquidityModal";
import { formatCurrency } from "../utils/format";
import { useWallet } from "../contexts/WalletContext";
import DynamicRewardCalculator from "../utils/rewardCalculator";
import PoolPositionSync from "../utils/poolPositionSync";
import DebugPoolPositions from "../utils/debugPoolPositions";
import toast from "react-hot-toast";

const Dashboard: React.FC = () => {
  const { publicKey } = useWallet();
  const [selectedView, setSelectedView] = useState<
    "overview" | "pools" | "positions" | "rewards"
  >("overview");
  const [selectedPoolId, setSelectedPoolId] = useState<string | null>(null);
  const [basePools, setBasePools] = useState<PoolData[]>([]); // Base pool data without user positions
  const [pools, setPools] = useState<PoolData[]>([]); // Pools with dynamic user positions
  const [userPositions, setUserPositions] = useState<UserPosition[]>([]);
  const [rewards, setRewards] = useState<RewardData[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddLiquidityModal, setShowAddLiquidityModal] = useState(false);
  const [selectedPoolForLiquidity, setSelectedPoolForLiquidity] =
    useState<PoolData | null>(null);

  // Update rewards and sync pool positions every 10 seconds
  useEffect(() => {
    const updateRewardsAndPositions = () => {
      if (publicKey) {
        console.log("🔄 Updating rewards and pool positions...");

        const calculatedRewards =
          DynamicRewardCalculator.calculateRewards(publicKey);
        const userPositions =
          DynamicRewardCalculator.getUserPositions(publicKey);

        // Update rewards data
        const newRewards: RewardData[] = [];
        if (calculatedRewards.totalAccumulated > 0) {
          newRewards.push({
            id: "dynamic-reward-1",
            userAddress: publicKey,
            poolId: userPositions[0]?.poolId || "pool-1",
            amount: Math.round(calculatedRewards.totalAccumulated * 100) / 100,
            assetCode: userPositions[0]?.assetCode || "XLM",
            earnedAt: new Date().toISOString(),
            claimed: false,
          });
        }

        setRewards(newRewards);

        // Update positions
        const newPositions: UserPosition[] = userPositions.map(
          (pos, index) => ({
            id: `pos-${index + 1}`,
            poolId: pos.poolId,
            amount: pos.amount,
            entryTime: pos.entryTime.toISOString(),
            lastClaim: new Date(
              Date.now() - 2 * 24 * 60 * 60 * 1000
            ).toISOString(),
            accumulatedRewards:
              Math.round(calculatedRewards.totalAccumulated * 100) / 100,
            timeWeightedScore: 1.15,
            estimatedAPY: pos.currentAPY,
          })
        );

        setUserPositions(newPositions);

        // Sync pools with dynamic user positions
        const updatedPools = PoolPositionSync.updatePoolsWithUserPositions(
          basePools,
          publicKey
        );
        setPools(updatedPools);

        // Debug logging
        console.log("🔄 Pool position sync update:");
        updatedPools.forEach((pool) => {
          if (pool.userPosition) {
            console.log(
              `  ✅ ${pool.id}: ${pool.userPosition.amount} ${
                pool.assetPair.assetACode
              } (${pool.userPosition.accumulatedRewards.toFixed(4)} rewards)`
            );
          } else {
            console.log(`  ❌ ${pool.id}: No position`);
          }
        });

        console.log("✅ Updated pools with dynamic positions");
      } else {
        // No user connected, clear positions from pools
        const clearedPools = PoolPositionSync.updatePoolsWithUserPositions(
          basePools,
          null
        );
        setPools(clearedPools);
        setUserPositions([]);
        setRewards([]);
      }
    };

    // Initial update
    updateRewardsAndPositions();

    // Update every 10 seconds
    const interval = setInterval(updateRewardsAndPositions, 10000);

    return () => clearInterval(interval);
  }, [publicKey, basePools]);

  // Mock data for demonstration - will be replaced with API calls in later tasks
  useEffect(() => {
    const mockPools: PoolData[] = [
      {
        id: "pool-1",
        assetPair: {
          assetA: "XLM",
          assetB: "USDC",
          assetACode: "XLM",
          assetBCode: "USDC",
          assetAIssuer: undefined, // XLM is native
          assetBIssuer:
            "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
        },
        currentAPY: 18.2,
        liquidityDepth: 2500000,
        volume24h: 450000,
        healthScore: 8500,
        corridorImportance: 9,
        baseRate: 8.0,
        totalLiquidity: 2500000,
        active: true,
        lastUpdate: new Date().toISOString(),
        // Remove static userPosition - will be added dynamically
      },
      {
        id: "pool-2",
        assetPair: {
          assetA: "XLM",
          assetB: "EURC",
          assetACode: "XLM",
          assetBCode: "EURC",
          assetAIssuer: undefined, // XLM is native
          assetBIssuer:
            "GA6HCMBLTZS5VYYBCATRBRZ3BZJMAFUDKYYF6AH6MVCMGWMRDNSWJPIH",
        },
        currentAPY: 22.8,
        liquidityDepth: 1800000,
        volume24h: 320000,
        healthScore: 8800,
        corridorImportance: 8,
        baseRate: 6.5,
        totalLiquidity: 1800000,
        active: true,
        lastUpdate: new Date().toISOString(),
      },
      {
        id: "pool-3",
        assetPair: {
          assetA: "XLM",
          assetB: "AQUA",
          assetACode: "XLM",
          assetBCode: "AQUA",
          assetAIssuer: undefined, // XLM is native
          assetBIssuer:
            "GBNZILSTVQZ4R7IKQDGHYGY2QXL5QOFJYQMXPKWRRM5PAV7Y4M67AQUA",
        },
        currentAPY: 15.5,
        liquidityDepth: 1200000,
        volume24h: 280000,
        healthScore: 7500,
        corridorImportance: 6,
        baseRate: 5.0,
        totalLiquidity: 1200000,
        active: true,
        lastUpdate: new Date().toISOString(),
      },
      {
        id: "pool-4",
        assetPair: {
          assetA: "USDC",
          assetB: "EURC",
          assetACode: "USDC",
          assetBCode: "EURC",
          assetAIssuer:
            "GA5ZSEJYB37JRC5AVCIA5MOP4RHTM335X2KGX3IHOJAPP5RE34K4KZVN",
          assetBIssuer:
            "GA6HCMBLTZS5VYYBCATRBRZ3BZJMAFUDKYYF6AH6MVCMGWMRDNSWJPIH",
        },
        currentAPY: 28.5,
        liquidityDepth: 3200000,
        volume24h: 890000,
        healthScore: 9200,
        corridorImportance: 10,
        baseRate: 5.0,
        totalLiquidity: 3200000,
        active: true,
        lastUpdate: new Date().toISOString(),
      },
    ];

    // Simulate loading
    setTimeout(() => {
      setBasePools(mockPools);

      // Initial sync with user positions
      const initialPools = PoolPositionSync.updatePoolsWithUserPositions(
        mockPools,
        publicKey
      );
      setPools(initialPools);

      setLoading(false);
      console.log("📊 Loaded base pools and synced with user positions");
    }, 1000);
  }, [publicKey]);

  const handlePoolSelect = (poolId: string) => {
    setSelectedPoolId(poolId);
    setSelectedView("pools");
  };

  const handleAddLiquidity = (poolId: string) => {
    const pool = pools.find((p) => p.id === poolId);
    if (pool) {
      setSelectedPoolForLiquidity(pool);
      setShowAddLiquidityModal(true);
    }
  };

  const handleAddLiquiditySuccess = () => {
    toast.success("🎉 Liquidity added successfully!");

    // Close modal
    setShowAddLiquidityModal(false);
    setSelectedPoolForLiquidity(null);

    // Refresh pool positions immediately
    if (publicKey) {
      const updatedPools = PoolPositionSync.updatePoolsWithUserPositions(
        basePools,
        publicKey
      );
      setPools(updatedPools);
      console.log("🔄 Refreshed pools after liquidity addition");
    }

    // Show success message
    setTimeout(() => {
      toast.success("📊 Position updated! Rewards are now accumulating.");
    }, 1000);
  };

  const handleClaimRewards = (rewardId: string) => {
    if (!publicKey) {
      toast.error("Please connect your wallet first");
      return;
    }

    console.log("🎯 Claiming reward:", rewardId);

    // Claim rewards using dynamic calculator
    const claimedAmount = DynamicRewardCalculator.claimRewards(publicKey);

    if (claimedAmount > 0) {
      // Update rewards state to show as claimed
      setRewards((prev) =>
        prev.map((reward) =>
          reward.id === rewardId
            ? { ...reward, claimed: true, claimedAt: new Date().toISOString() }
            : reward
        )
      );

      toast.success(
        `💰 Successfully claimed ${claimedAmount.toFixed(
          4
        )} XLM! Check your wallet balance.`
      );
    } else {
      toast.error("No rewards available to claim");
    }
  };

  const mockHealthBreakdown: PoolHealthBreakdown = {
    liquidityScore: 85,
    volumeScore: 78,
    stabilityScore: 92,
    efficiencyScore: 88,
    overallScore: 85,
    weights: {
      liquidity: 0.4,
      volume: 0.3,
      stability: 0.2,
      efficiency: 0.1,
    },
  };

  const totalLiquidity = pools.reduce(
    (sum, pool) => sum + pool.liquidityDepth,
    0
  );
  const totalVolume = pools.reduce((sum, pool) => sum + pool.volume24h, 0);
  const activePools = pools.filter((pool) => pool.active).length;

  if (selectedView === "pools" && selectedPoolId) {
    const selectedPool = pools.find((pool) => pool.id === selectedPoolId);
    if (selectedPool) {
      return (
        <PoolDetailView
          pool={selectedPool}
          healthBreakdown={mockHealthBreakdown}
          onBack={() => {
            setSelectedPoolId(null);
            setSelectedView("overview");
          }}
          onAddLiquidity={handleAddLiquidity}
          loading={loading}
        />
      );
    }
  }

  return (
    <div className="space-y-6">
      {/* Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <h2 className="text-2xl font-bold text-gray-900">
          Liquidity Pool Dashboard
        </h2>
        <nav className="flex space-x-4">
          {[
            { key: "overview", label: "Overview" },
            { key: "pools", label: "Pools" },
            { key: "positions", label: "My Positions" },
            { key: "rewards", label: "Rewards" },
          ].map((tab) => (
            <button
              key={tab.key}
              onClick={() => {
                setSelectedView(tab.key as any);
                setSelectedPoolId(null);
              }}
              className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${
                selectedView === tab.key
                  ? "bg-stellar-600 text-white"
                  : "text-gray-600 hover:text-gray-900 hover:bg-gray-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Overview */}
      {selectedView === "overview" && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Active Pools
              </h3>
              <p className="text-3xl font-bold text-stellar-600">
                {loading ? "-" : activePools}
              </p>
              <p className="text-sm text-gray-500 mt-1">Registered AMM pools</p>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                Total Liquidity
              </h3>
              <p className="text-3xl font-bold text-liquidity-600">
                {loading ? "-" : formatCurrency(totalLiquidity)}
              </p>
              <p className="text-sm text-gray-500 mt-1">Across all pools</p>
            </div>

            <div className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-2">
                24h Volume
              </h3>
              <p className="text-3xl font-bold text-gray-700">
                {loading ? "-" : formatCurrency(totalVolume)}
              </p>
              <p className="text-sm text-gray-500 mt-1">Trading activity</p>
            </div>
          </div>

          <PoolRankings
            pools={pools}
            onPoolSelect={handlePoolSelect}
            onAddLiquidity={handleAddLiquidity}
            loading={loading}
          />
        </>
      )}

      {/* Pools View */}
      {selectedView === "pools" && !selectedPoolId && (
        <PoolRankings
          pools={pools}
          onPoolSelect={handlePoolSelect}
          onAddLiquidity={handleAddLiquidity}
          loading={loading}
        />
      )}

      {/* Positions View */}
      {selectedView === "positions" && (
        <UserPositions
          positions={userPositions}
          pools={pools}
          onPoolSelect={handlePoolSelect}
          onClaimRewards={handleClaimRewards}
          loading={loading}
        />
      )}

      {/* Rewards View */}
      {selectedView === "rewards" && (
        <RewardDisplay
          rewards={rewards}
          pools={pools}
          onClaimReward={handleClaimRewards}
          loading={loading}
        />
      )}

      {/* Add Liquidity Modal */}
      {showAddLiquidityModal && selectedPoolForLiquidity && (
        <AddLiquidityModal
          pool={selectedPoolForLiquidity}
          isOpen={showAddLiquidityModal}
          onClose={() => {
            setShowAddLiquidityModal(false);
            setSelectedPoolForLiquidity(null);
          }}
          onSuccess={handleAddLiquiditySuccess}
        />
      )}
    </div>
  );
};

export default Dashboard;
