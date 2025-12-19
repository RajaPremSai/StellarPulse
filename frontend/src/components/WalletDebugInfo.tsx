import React, { useState, useEffect } from "react";
import { AlertCircleIcon, CheckCircleIcon, RefreshCwIcon } from "lucide-react";

interface WalletDebugInfoProps {
  onClose?: () => void;
}

const WalletDebugInfo: React.FC<WalletDebugInfoProps> = ({ onClose }) => {
  const [debugInfo, setDebugInfo] = useState({
    freighterGlobal: false,
    freighterApi: false,
    isConnected: false,
    publicKey: null as string | null,
    error: null as string | null,
    userAgent: "",
    extensionVersion: null as string | null,
  });

  const checkWalletStatus = async () => {
    const info = {
      freighterGlobal: typeof (window as any).freighter !== "undefined",
      freighterApi: false,
      isConnected: false,
      publicKey: null as string | null,
      error: null as string | null,
      userAgent: navigator.userAgent,
      extensionVersion: null as string | null,
    };

    try {
      // Check if Freighter API is available
      const { isConnected, getPublicKey } = await import(
        "@stellar/freighter-api"
      );
      info.freighterApi = typeof isConnected === "function";

      if (info.freighterApi) {
        // Check connection status
        info.isConnected = await isConnected();

        if (info.isConnected) {
          info.publicKey = await getPublicKey();
        }

        // Try to get extension version if available
        if ((window as any).freighter?.version) {
          info.extensionVersion = (window as any).freighter.version;
        }
      }
    } catch (error: any) {
      info.error = error.message;
    }

    setDebugInfo(info);
  };

  useEffect(() => {
    checkWalletStatus();
  }, []);

  const getStatusIcon = (status: boolean) => {
    return status ? (
      <CheckCircleIcon className="h-4 w-4 text-green-600" />
    ) : (
      <AlertCircleIcon className="h-4 w-4 text-red-600" />
    );
  };

  const installFreighter = () => {
    window.open("https://freighter.app/", "_blank");
  };

  const refreshPage = () => {
    window.location.reload();
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4 p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Wallet Connection Debug
          </h3>
          {onClose && (
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600"
            >
              ×
            </button>
          )}
        </div>

        <div className="space-y-4">
          {/* Freighter Detection */}
          <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
            <span className="text-sm font-medium">
              Freighter Extension Detected
            </span>
            {getStatusIcon(debugInfo.freighterGlobal)}
          </div>

          <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
            <span className="text-sm font-medium">Freighter API Available</span>
            {getStatusIcon(debugInfo.freighterApi)}
          </div>

          <div className="flex items-center justify-between p-3 bg-gray-50 rounded">
            <span className="text-sm font-medium">Wallet Connected</span>
            {getStatusIcon(debugInfo.isConnected)}
          </div>

          {/* Public Key */}
          {debugInfo.publicKey && (
            <div className="p-3 bg-green-50 rounded">
              <span className="text-sm font-medium text-green-800">
                Public Key:
              </span>
              <p className="text-xs font-mono text-green-700 mt-1 break-all">
                {debugInfo.publicKey}
              </p>
            </div>
          )}

          {/* Extension Version */}
          {debugInfo.extensionVersion && (
            <div className="p-3 bg-blue-50 rounded">
              <span className="text-sm font-medium text-blue-800">
                Extension Version:
              </span>
              <p className="text-sm text-blue-700">
                {debugInfo.extensionVersion}
              </p>
            </div>
          )}

          {/* Error */}
          {debugInfo.error && (
            <div className="p-3 bg-red-50 rounded">
              <span className="text-sm font-medium text-red-800">Error:</span>
              <p className="text-sm text-red-700 mt-1">{debugInfo.error}</p>
            </div>
          )}

          {/* Browser Info */}
          <div className="p-3 bg-gray-50 rounded">
            <span className="text-sm font-medium text-gray-800">Browser:</span>
            <p className="text-xs text-gray-600 mt-1">
              {debugInfo.userAgent.includes("Chrome")
                ? "Chrome"
                : debugInfo.userAgent.includes("Firefox")
                ? "Firefox"
                : debugInfo.userAgent.includes("Safari")
                ? "Safari"
                : "Other"}
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-4">
            <button
              onClick={checkWalletStatus}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
            >
              <RefreshCwIcon className="h-4 w-4" />
              Refresh Status
            </button>

            {!debugInfo.freighterGlobal && (
              <button
                onClick={installFreighter}
                className="px-4 py-2 bg-stellar-600 text-white rounded hover:bg-stellar-700 transition-colors"
              >
                Install Freighter
              </button>
            )}

            <button
              onClick={refreshPage}
              className="px-4 py-2 bg-gray-600 text-white rounded hover:bg-gray-700 transition-colors"
            >
              Refresh Page
            </button>
          </div>

          {/* Troubleshooting Tips */}
          <div className="mt-6 p-4 bg-yellow-50 rounded border border-yellow-200">
            <h4 className="text-sm font-semibold text-yellow-800 mb-2">
              Troubleshooting Tips:
            </h4>
            <ul className="text-sm text-yellow-700 space-y-1">
              <li>• Make sure Freighter extension is installed and enabled</li>
              <li>• Try refreshing the page after installing the extension</li>
              <li>• Check if the extension is blocked by your browser</li>
              <li>
                • Make sure you're using a supported browser (Chrome, Firefox,
                Edge)
              </li>
              <li>• Try disabling other wallet extensions temporarily</li>
              <li>• Check browser console for additional error messages</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WalletDebugInfo;
