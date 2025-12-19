import React, { useState } from "react";
import {
  Wallet,
  LogOut,
  RefreshCw,
  AlertCircle,
  CheckCircle,
  HelpCircleIcon,
} from "lucide-react";
import { useWallet } from "../contexts/WalletContext";
import { formatCurrency } from "../utils/format";
import WalletDebugInfo from "./WalletDebugInfo";

const WalletConnection: React.FC = () => {
  const {
    isConnected,
    publicKey,
    isLoading,
    error,
    balances,
    connect,
    disconnect,
    refreshBalances,
  } = useWallet();

  const [showBalances, setShowBalances] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showDebugInfo, setShowDebugInfo] = useState(false);

  const handleConnect = async () => {
    await connect();
  };

  const handleDisconnect = () => {
    disconnect();
    setShowBalances(false);
  };

  const handleRefreshBalances = async () => {
    setIsRefreshing(true);
    await refreshBalances();
    setIsRefreshing(false);
  };

  const formatPublicKey = (key: string) => {
    return `${key.slice(0, 4)}...${key.slice(-4)}`;
  };

  const getXLMBalance = () => {
    const xlmBalance = balances.find((b) => b.isNative);
    return xlmBalance ? parseFloat(xlmBalance.balance) : 0;
  };

  if (!isConnected) {
    return (
      <div className="flex items-center space-x-3">
        {error && (
          <div className="flex items-center text-red-600 text-sm">
            <AlertCircle className="w-4 h-4 mr-1" />
            <span className="hidden sm:inline">Connection failed</span>
            <button
              onClick={() => setShowDebugInfo(true)}
              className="ml-2 p-1 text-red-500 hover:text-red-700"
              title="Show debug information"
            >
              <HelpCircleIcon className="w-4 h-4" />
            </button>
          </div>
        )}

        <button
          onClick={handleConnect}
          disabled={isLoading}
          className="flex items-center space-x-2 px-4 py-2 bg-stellar-600 text-white rounded-lg hover:bg-stellar-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          {isLoading ? (
            <RefreshCw className="w-4 h-4 animate-spin" />
          ) : (
            <Wallet className="w-4 h-4" />
          )}
          <span className="hidden sm:inline">
            {isLoading ? "Connecting..." : "Connect Wallet"}
          </span>
        </button>

        {/* Debug button for troubleshooting */}
        <button
          onClick={() => setShowDebugInfo(true)}
          className="p-2 text-gray-500 hover:text-gray-700"
          title="Debug wallet connection"
        >
          <HelpCircleIcon className="w-4 h-4" />
        </button>

        {/* Debug Info Modal */}
        {showDebugInfo && (
          <WalletDebugInfo onClose={() => setShowDebugInfo(false)} />
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="flex items-center space-x-3">
        {/* Connection status indicator */}
        <div className="flex items-center text-green-600 text-sm">
          <CheckCircle className="w-4 h-4 mr-1" />
          <span className="hidden sm:inline">Connected</span>
        </div>

        {/* Wallet info button */}
        <button
          onClick={() => setShowBalances(!showBalances)}
          className="flex items-center space-x-2 px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
        >
          <Wallet className="w-4 h-4" />
          <span className="font-mono text-sm">
            {formatPublicKey(publicKey!)}
          </span>
          <span className="hidden md:inline text-sm text-gray-500">
            {formatCurrency(getXLMBalance())} XLM
          </span>
        </button>

        {/* Disconnect button */}
        <button
          onClick={handleDisconnect}
          className="p-2 text-gray-500 hover:text-red-600 transition-colors"
          title="Disconnect wallet"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </div>

      {/* Balances dropdown */}
      {showBalances && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50">
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-gray-900">Wallet Balances</h3>
              <button
                onClick={handleRefreshBalances}
                disabled={isRefreshing}
                className="p-1 text-gray-500 hover:text-gray-700 disabled:opacity-50"
                title="Refresh balances"
              >
                <RefreshCw
                  className={`w-4 h-4 ${isRefreshing ? "animate-spin" : ""}`}
                />
              </button>
            </div>

            <div className="space-y-2">
              {balances.length === 0 ? (
                <div className="text-gray-500 text-sm text-center py-4">
                  No assets found
                </div>
              ) : (
                balances.map((balance, index) => (
                  <div
                    key={index}
                    className="flex items-center justify-between p-2 bg-gray-50 rounded"
                  >
                    <div>
                      <div className="font-medium text-gray-900">
                        {balance.assetCode}
                      </div>
                      {balance.assetIssuer && (
                        <div className="text-xs text-gray-500 font-mono">
                          {formatPublicKey(balance.assetIssuer)}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <div className="font-medium text-gray-900">
                        {parseFloat(balance.balance).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 7,
                        })}
                      </div>
                      {balance.limit && (
                        <div className="text-xs text-gray-500">
                          Limit: {parseFloat(balance.limit).toLocaleString()}
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="mt-3 pt-3 border-t border-gray-200">
              <div className="text-xs text-gray-500 font-mono">{publicKey}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WalletConnection;
