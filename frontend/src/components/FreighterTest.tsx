import React, { useState, useEffect } from "react";
import { CheckCircleIcon, XCircleIcon, AlertCircleIcon } from "lucide-react";

const FreighterTest: React.FC = () => {
  const [testResults, setTestResults] = useState({
    extensionDetected: false,
    apiAvailable: false,
    canConnect: false,
    publicKey: null as string | null,
    error: null as string | null,
  });

  const runTests = async () => {
    const results = {
      extensionDetected: false,
      apiAvailable: false,
      canConnect: false,
      publicKey: null as string | null,
      error: null as string | null,
    };

    try {
      // Test 1: Check if Freighter extension is detected
      results.extensionDetected =
        typeof (window as any).freighter !== "undefined";

      // Test 2: Check if Freighter API is available
      try {
        const freighterApi = await import("@stellar/freighter-api");
        results.apiAvailable = typeof freighterApi.isConnected === "function";
      } catch (error) {
        results.error =
          "Failed to import Freighter API: " + (error as Error).message;
      }

      // Test 3: Try to connect
      if (results.apiAvailable) {
        try {
          const freighterApi = await import("@stellar/freighter-api");

          const connected = await freighterApi.isConnected();
          if (connected) {
            results.canConnect = true;
            results.publicKey = await freighterApi.getPublicKey();
          } else {
            // Try to get public key directly - Freighter will prompt if needed
            try {
              results.publicKey = await freighterApi.getPublicKey();
              results.canConnect = true;
            } catch (error) {
              results.error =
                "Failed to get public key: " + (error as Error).message;
            }
          }
        } catch (error) {
          results.error = "Connection test failed: " + (error as Error).message;
        }
      }
    } catch (error) {
      results.error = "Test failed: " + (error as Error).message;
    }

    setTestResults(results);
  };

  useEffect(() => {
    runTests();
  }, []);

  const getStatusIcon = (status: boolean) => {
    return status ? (
      <CheckCircleIcon className="h-5 w-5 text-green-600" />
    ) : (
      <XCircleIcon className="h-5 w-5 text-red-600" />
    );
  };

  return (
    <div className="max-w-2xl mx-auto p-6 bg-white rounded-lg shadow-lg">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">
        Freighter Wallet Integration Test
      </h2>

      <div className="space-y-4">
        {/* Test Results */}
        <div className="grid gap-4">
          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
              <h3 className="font-medium text-gray-900">Extension Detected</h3>
              <p className="text-sm text-gray-600">
                Checks if window.freighter is available
              </p>
            </div>
            {getStatusIcon(testResults.extensionDetected)}
          </div>

          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
              <h3 className="font-medium text-gray-900">API Available</h3>
              <p className="text-sm text-gray-600">
                Checks if @stellar/freighter-api can be imported
              </p>
            </div>
            {getStatusIcon(testResults.apiAvailable)}
          </div>

          <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
            <div>
              <h3 className="font-medium text-gray-900">Can Connect</h3>
              <p className="text-sm text-gray-600">
                Tests actual connection to Freighter
              </p>
            </div>
            {getStatusIcon(testResults.canConnect)}
          </div>
        </div>

        {/* Public Key Display */}
        {testResults.publicKey && (
          <div className="p-4 bg-green-50 rounded-lg border border-green-200">
            <h3 className="font-medium text-green-800 mb-2">
              Connected Public Key:
            </h3>
            <p className="font-mono text-sm text-green-700 break-all">
              {testResults.publicKey}
            </p>
          </div>
        )}

        {/* Error Display */}
        {testResults.error && (
          <div className="p-4 bg-red-50 rounded-lg border border-red-200">
            <div className="flex items-start gap-2">
              <AlertCircleIcon className="h-5 w-5 text-red-600 mt-0.5" />
              <div>
                <h3 className="font-medium text-red-800">Error:</h3>
                <p className="text-sm text-red-700 mt-1">{testResults.error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Manual Test Button */}
        <div className="pt-4 border-t border-gray-200">
          <button
            onClick={runTests}
            className="w-full px-4 py-2 bg-stellar-600 text-white rounded-lg hover:bg-stellar-700 transition-colors"
          >
            Run Tests Again
          </button>
        </div>

        {/* Troubleshooting Guide */}
        <div className="mt-6 p-4 bg-yellow-50 rounded-lg border border-yellow-200">
          <h3 className="font-medium text-yellow-800 mb-2">Troubleshooting:</h3>
          <ul className="text-sm text-yellow-700 space-y-1">
            <li>1. Make sure Freighter is installed from freighter.app</li>
            <li>2. Check that the extension is enabled in your browser</li>
            <li>3. Try refreshing the page after installing</li>
            <li>4. Make sure you're using Chrome, Firefox, or Edge</li>
            <li>5. Disable other wallet extensions temporarily</li>
            <li>6. Check browser console for additional errors</li>
          </ul>
        </div>

        {/* Browser Info */}
        <div className="mt-4 p-3 bg-gray-100 rounded text-sm text-gray-600">
          <strong>Browser:</strong> {navigator.userAgent}
        </div>
      </div>
    </div>
  );
};

export default FreighterTest;
