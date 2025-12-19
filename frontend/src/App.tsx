import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "react-query";
import { Toaster } from "react-hot-toast";
import { WalletProvider } from "./contexts/WalletContext";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import FreighterTest from "./components/FreighterTest";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <WalletProvider>
        <Router>
          <div className="min-h-screen bg-gray-50">
            <Layout>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/wallet-test" element={<FreighterTest />} />
                {/* Additional routes will be added in later tasks */}
              </Routes>
            </Layout>
            <Toaster position="top-right" />
          </div>
        </Router>
      </WalletProvider>
    </QueryClientProvider>
  );
}

export default App;
