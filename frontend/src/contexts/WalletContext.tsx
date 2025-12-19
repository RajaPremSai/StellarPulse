import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  ReactNode,
} from "react";
import { WalletState, AssetBalance } from "../types";
import { walletService, WalletError } from "../utils/walletService";
import toast from "react-hot-toast";

// Wallet context state
interface WalletContextState extends WalletState {
  balances: AssetBalance[];
  connect: () => Promise<void>;
  disconnect: () => void;
  refreshBalances: () => Promise<void>;
  signAndSubmit: (xdr: string) => Promise<{ hash: string; success: boolean }>;
}

// Action types
type WalletAction =
  | { type: "SET_LOADING"; payload: boolean }
  | {
      type: "SET_CONNECTED";
      payload: { publicKey: string; balances: AssetBalance[] };
    }
  | { type: "SET_ERROR"; payload: string }
  | { type: "SET_BALANCES"; payload: AssetBalance[] }
  | { type: "DISCONNECT" }
  | { type: "CLEAR_ERROR" };

// Initial state
const initialState: WalletContextState = {
  isConnected: false,
  publicKey: null,
  isLoading: false,
  error: null,
  balances: [],
  connect: async () => {},
  disconnect: () => {},
  refreshBalances: async () => {},
  signAndSubmit: async () => ({ hash: "", success: false }),
};

// Reducer
const walletReducer = (
  state: WalletContextState,
  action: WalletAction
): WalletContextState => {
  switch (action.type) {
    case "SET_LOADING":
      return { ...state, isLoading: action.payload, error: null };

    case "SET_CONNECTED":
      return {
        ...state,
        isConnected: true,
        publicKey: action.payload.publicKey,
        balances: action.payload.balances,
        isLoading: false,
        error: null,
      };

    case "SET_ERROR":
      return {
        ...state,
        error: action.payload,
        isLoading: false,
      };

    case "SET_BALANCES":
      return {
        ...state,
        balances: action.payload,
      };

    case "DISCONNECT":
      return {
        ...state,
        isConnected: false,
        publicKey: null,
        balances: [],
        error: null,
      };

    case "CLEAR_ERROR":
      return {
        ...state,
        error: null,
      };

    default:
      return state;
  }
};

// Create context
const WalletContext = createContext<WalletContextState>(initialState);

// Provider component
interface WalletProviderProps {
  children: ReactNode;
}

export const WalletProvider: React.FC<WalletProviderProps> = ({ children }) => {
  const [state, dispatch] = useReducer(walletReducer, initialState);

  // Connect wallet function
  const connect = async () => {
    dispatch({ type: "SET_LOADING", payload: true });

    try {
      const publicKey = await walletService.connect();

      // Check if account is funded
      const isFunded = await walletService.isAccountFunded(publicKey);
      if (!isFunded) {
        toast.error(
          "Account not found. Please fund your account on Stellar testnet."
        );
        dispatch({ type: "SET_ERROR", payload: "Account not funded" });
        return;
      }

      // Get balances
      const balances = await walletService.getBalances(publicKey);

      dispatch({
        type: "SET_CONNECTED",
        payload: { publicKey, balances },
      });

      // Store connection in localStorage
      localStorage.setItem("wallet_connected", "true");
      localStorage.setItem("wallet_publickey", publicKey);

      toast.success("Wallet connected successfully!");
    } catch (error) {
      const walletError = error as WalletError;
      dispatch({ type: "SET_ERROR", payload: walletError.message });

      // Show user-friendly error messages
      if (walletError.code === "FREIGHTER_NOT_INSTALLED") {
        toast.error("Please install Freighter wallet extension");
      } else if (walletError.code === "USER_DECLINED") {
        toast.error("Wallet connection was declined");
      } else {
        toast.error("Failed to connect wallet");
      }
    }
  };

  // Disconnect wallet function
  const disconnect = () => {
    dispatch({ type: "DISCONNECT" });
    localStorage.removeItem("wallet_connected");
    localStorage.removeItem("wallet_publickey");
    toast.success("Wallet disconnected");
  };

  // Refresh balances function
  const refreshBalances = async () => {
    if (!state.publicKey) return;

    try {
      const balances = await walletService.getBalances(state.publicKey);
      dispatch({ type: "SET_BALANCES", payload: balances });
    } catch (error) {
      console.error("Failed to refresh balances:", error);
      toast.error("Failed to refresh balances");
    }
  };

  // Sign and submit transaction function
  const signAndSubmit = async (xdr: string) => {
    if (!state.publicKey) {
      throw new Error("Wallet not connected");
    }

    try {
      const result = await walletService.signAndSubmitTransaction(xdr);

      if (result.success) {
        toast.success("Transaction submitted successfully!");
        // Refresh balances after successful transaction
        await refreshBalances();
      } else {
        toast.error("Transaction failed");
      }

      return result;
    } catch (error) {
      const walletError = error as WalletError;

      if (walletError.code === "USER_DECLINED_SIGNING") {
        toast.error("Transaction signing was declined");
      } else {
        toast.error("Transaction failed: " + walletError.message);
      }

      throw error;
    }
  };

  // Auto-connect on app load if previously connected
  useEffect(() => {
    const autoConnect = async () => {
      const wasConnected = localStorage.getItem("wallet_connected");
      const storedPublicKey = localStorage.getItem("wallet_publickey");

      if (wasConnected && storedPublicKey) {
        try {
          // Verify the connection is still valid
          const currentPublicKey = await walletService.getCurrentPublicKey();

          if (currentPublicKey === storedPublicKey) {
            const balances = await walletService.getBalances(currentPublicKey);
            dispatch({
              type: "SET_CONNECTED",
              payload: { publicKey: currentPublicKey, balances },
            });
          } else {
            // Clear stale connection data
            localStorage.removeItem("wallet_connected");
            localStorage.removeItem("wallet_publickey");
          }
        } catch (error) {
          console.error("Auto-connect failed:", error);
          localStorage.removeItem("wallet_connected");
          localStorage.removeItem("wallet_publickey");
        }
      }
    };

    autoConnect();
  }, []);

  // Provide context value
  const contextValue: WalletContextState = {
    ...state,
    connect,
    disconnect,
    refreshBalances,
    signAndSubmit,
  };

  return (
    <WalletContext.Provider value={contextValue}>
      {children}
    </WalletContext.Provider>
  );
};

// Custom hook to use wallet context
export const useWallet = (): WalletContextState => {
  const context = useContext(WalletContext);

  if (!context) {
    throw new Error("useWallet must be used within a WalletProvider");
  }

  return context;
};
