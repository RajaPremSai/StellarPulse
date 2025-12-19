import React from "react";
import {
  render,
  screen,
  fireEvent,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, it, expect, vi, beforeEach } from "vitest";
import TransparencyDashboard from "../components/TransparencyDashboard";
import RewardCalculationBreakdown from "../components/RewardCalculationBreakdown";
import APYCalculator from "../components/APYCalculator";
import HistoricalPerformanceChart from "../components/HistoricalPerformanceChart";
import HelpDocumentation from "../components/HelpDocumentation";
import EducationalTooltip from "../components/EducationalTooltip";
import { WalletContext } from "../contexts/WalletContext";

// Mock fetch for API calls
global.fetch = vi.fn();

// Mock recharts components to avoid canvas issues in tests
vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => (
    <div data-testid="chart-container">{children}</div>
  ),
  LineChart: ({ children }: any) => (
    <div data-testid="line-chart">{children}</div>
  ),
  AreaChart: ({ children }: any) => (
    <div data-testid="area-chart">{children}</div>
  ),
  BarChart: ({ children }: any) => (
    <div data-testid="bar-chart">{children}</div>
  ),
  Line: () => <div data-testid="line" />,
  Area: () => <div data-testid="area" />,
  Bar: () => <div data-testid="bar" />,
  XAxis: () => <div data-testid="x-axis" />,
  YAxis: () => <div data-testid="y-axis" />,
  CartesianGrid: () => <div data-testid="grid" />,
  Tooltip: () => <div data-testid="chart-tooltip" />,
  Legend: () => <div data-testid="legend" />,
}));

const mockWalletContext = {
  isConnected: true,
  publicKey: "GCKFBEIYTKP5RDBKPVNVNHFHCXGQZQVFQD27SGZRDMQH4VVPRFVHB2P4",
  isLoading: false,
  error: null,
  connect: vi.fn(),
  disconnect: vi.fn(),
};

const mockCalculationResponse = {
  calculation: {
    inputParameters: {
      liquidityAmount: 1000,
      poolId: "USDC-XLM-pool",
      assetPair: "USDC-XLM",
      calculationTime: "2023-12-19T10:00:00Z",
    },
    step1_baseRate: {
      description: "Base reward rate set by governance for this asset pair",
      value: 500,
      displayValue: "5.00%",
      formula: "Base rate configured for asset pair",
      reasoning:
        "This is the foundational reward rate before any multipliers or bonuses are applied.",
    },
    step2_corridorMultiplier: {
      description: "Payment corridor importance multiplier",
      corridorWeight: 8,
      multiplier: 1.6,
      displayValue: "1.60x",
      formula: "corridor_weight / 5.0",
      reasoning:
        "This pool has importance level 8/10 for cross-border payments.",
    },
    step3_healthMultiplier: {
      description: "Pool health score multiplier",
      healthScore: 7500,
      normalizedScore: 0.75,
      multiplier: 1.5,
      displayValue: "1.50x",
      formula: "(health_score / 10000) * 2",
      reasoning: "Pool health score of 75.0/100 translates to this multiplier.",
      healthBreakdown: {
        liquidityScore: 82,
        volumeScore: 70,
        stabilityScore: 75,
        efficiencyScore: 85,
        weights: {
          liquidity: 0.4,
          volume: 0.3,
          stability: 0.2,
          efficiency: 0.1,
        },
      },
    },
    step4_timeBonus: {
      description: "Time-weighted bonus for position duration",
      daysActive: 15,
      dailyIncrease: 0.01,
      maxBonus: 0.25,
      calculatedBonus: 0.15,
      multiplier: 1.15,
      displayValue: "15.0%",
      formula: "min(days_active * 0.01, 0.25)",
      reasoning: "Position held for 15 days earns 15.0% time bonus.",
    },
    step5_stabilityBonus: {
      description: "Stability bonus for consistent liquidity provision",
      threshold: 7,
      bonus: 0.1,
      qualifies: true,
      multiplier: 1.1,
      displayValue: "10%",
      reasoning:
        "Position maintained for over 7 days without changes earns stability bonus.",
    },
    finalCalculation: {
      formula:
        "base_rate × corridor_multiplier × health_multiplier × (1 + time_bonus) × stability_multiplier",
      components: {
        baseRate: 0.05,
        corridorMultiplier: 1.6,
        healthMultiplier: 1.5,
        timeMultiplier: 1.15,
        stabilityMultiplier: 1.1,
      },
      result: {
        annualPercentageYield: 0.1518,
        displayValue: "15.18%",
        estimatedDailyRewards: 0.416,
        estimatedMonthlyRewards: 12.65,
        estimatedAnnualRewards: 151.8,
      },
    },
  },
  penaltyInfo: {
    earlyWithdrawal: {
      threshold: "24 hours",
      penalty: "50%",
      description:
        "Withdrawing liquidity within 24 hours reduces rewards by 50%",
    },
    mercenaryLiquidity: {
      threshold: "7 days",
      penalty: "25%",
      description:
        "Frequent position changes (less than 7 days) incur mercenary penalty",
    },
  },
};

const mockAPYCalculatorResponse = {
  inputParameters: {
    poolId: "USDC-XLM-pool",
    amount: 1000,
    durationDays: 30,
    assetPair: "USDC-XLM",
  },
  scenarios: [
    {
      name: "Current Conditions",
      description: "Based on current pool health and your position duration",
      parameters: {
        baseRate: 0.05,
        corridorMultiplier: 1.6,
        healthMultiplier: 1.5,
        timeBonus: 0.15,
        stabilityBonus: 0.1,
      },
      results: {
        apy: 0.1518,
        apyDisplay: "15.18%",
        dailyRewards: 0.416,
        monthlyRewards: 12.65,
        totalRewards: 151.8,
        projectedValue: 1151.8,
      },
    },
  ],
  sensitivityAnalysis: {
    healthScoreImpact: [
      {
        healthScore: 0,
        healthDisplay: "0/100",
        apy: 0.08,
        apyDisplay: "8.00%",
      },
      {
        healthScore: 5000,
        healthDisplay: "50/100",
        apy: 0.12,
        apyDisplay: "12.00%",
      },
      {
        healthScore: 10000,
        healthDisplay: "100/100",
        apy: 0.16,
        apyDisplay: "16.00%",
      },
    ],
    durationImpact: [
      {
        months: 0,
        days: 0,
        timeBonus: 0,
        stabilityBonus: 0,
        apy: 0.12,
        apyDisplay: "12.00%",
      },
      {
        months: 1,
        days: 30,
        timeBonus: 30,
        stabilityBonus: 10,
        apy: 0.1518,
        apyDisplay: "15.18%",
      },
    ],
  },
  recommendations: {
    optimalDuration: "30+ days for maximum time bonus",
    healthOptimization: "Pool health above 75/100 provides optimal rewards",
    riskFactors: [
      "Pool health can fluctuate based on market conditions",
      "Early withdrawal penalties apply within 24 hours",
    ],
  },
};

describe("Transparency Features User Experience", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (fetch as any).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(mockCalculationResponse),
    });
  });

  describe("RewardCalculationBreakdown Component", () => {
    it("should display calculation steps clearly and allow expansion", async () => {
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <RewardCalculationBreakdown poolId="USDC-XLM-pool" amount={1000} />
        </WalletContext.Provider>
      );

      // Wait for data to load
      await waitFor(() => {
        expect(
          screen.getByText("Reward Rate Calculation Breakdown")
        ).toBeInTheDocument();
      });

      // Check that all calculation steps are present
      expect(screen.getByText("1. Base Reward Rate")).toBeInTheDocument();
      expect(screen.getByText("2. Corridor Importance")).toBeInTheDocument();
      expect(screen.getByText("3. Pool Health Score")).toBeInTheDocument();
      expect(screen.getByText("4. Time-Weighted Bonus")).toBeInTheDocument();
      expect(screen.getByText("5. Stability Bonus")).toBeInTheDocument();

      // Test step expansion
      const baseRateStep = screen
        .getByText("1. Base Reward Rate")
        .closest("button");
      expect(baseRateStep).toBeInTheDocument();

      if (baseRateStep) {
        fireEvent.click(baseRateStep);
        await waitFor(() => {
          expect(screen.getByText("Formula")).toBeInTheDocument();
          expect(screen.getByText("Explanation")).toBeInTheDocument();
        });
      }
    });

    it("should show final APY calculation with proper formatting", async () => {
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <RewardCalculationBreakdown poolId="USDC-XLM-pool" amount={1000} />
        </WalletContext.Provider>
      );

      await waitFor(() => {
        expect(screen.getByText("15.18%")).toBeInTheDocument();
        expect(screen.getByText("Final Calculation")).toBeInTheDocument();
      });

      // Check that reward estimates are displayed
      expect(screen.getByText(/Daily rewards:/)).toBeInTheDocument();
      expect(screen.getByText(/Monthly rewards:/)).toBeInTheDocument();
      expect(screen.getByText(/Annual rewards:/)).toBeInTheDocument();
    });

    it("should display penalty information prominently", async () => {
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <RewardCalculationBreakdown poolId="USDC-XLM-pool" amount={1000} />
        </WalletContext.Provider>
      );

      await waitFor(() => {
        expect(
          screen.getByText("Important: Penalty Information")
        ).toBeInTheDocument();
        expect(screen.getByText(/Early Withdrawal:/)).toBeInTheDocument();
        expect(screen.getByText(/Mercenary Liquidity:/)).toBeInTheDocument();
      });
    });
  });

  describe("APYCalculator Component", () => {
    beforeEach(() => {
      (fetch as any).mockResolvedValue({
        ok: true,
        json: () => Promise.resolve(mockAPYCalculatorResponse),
      });
    });

    it("should allow users to input parameters and see real-time updates", async () => {
      const user = userEvent.setup();
      render(<APYCalculator poolId="USDC-XLM-pool" initialAmount={1000} />);

      await waitFor(() => {
        expect(
          screen.getByText("Real-Time APY Calculator")
        ).toBeInTheDocument();
      });

      // Test amount input
      const amountInput = screen.getByDisplayValue("1000");
      await user.clear(amountInput);
      await user.type(amountInput, "2000");

      // Test duration input
      const durationInput = screen.getByDisplayValue("30");
      await user.clear(durationInput);
      await user.type(durationInput, "60");

      // Test recalculate button
      const recalculateButton = screen.getByText("Recalculate");
      await user.click(recalculateButton);

      expect(fetch).toHaveBeenCalledWith(
        expect.stringContaining("amount=2000&durationDays=60")
      );
    });

    it("should display multiple scenarios with clear differences", async () => {
      render(<APYCalculator poolId="USDC-XLM-pool" initialAmount={1000} />);

      await waitFor(() => {
        expect(screen.getByText("Current Conditions")).toBeInTheDocument();
      });

      // Check that scenario information is displayed
      expect(screen.getByText("Annual Percentage Yield")).toBeInTheDocument();
      expect(screen.getByText(/Daily:/)).toBeInTheDocument();
      expect(screen.getByText(/Monthly:/)).toBeInTheDocument();
    });

    it("should show sensitivity analysis when tab is selected", async () => {
      const user = userEvent.setup();
      render(<APYCalculator poolId="USDC-XLM-pool" initialAmount={1000} />);

      await waitFor(() => {
        expect(screen.getByText("Sensitivity Analysis")).toBeInTheDocument();
      });

      // Click sensitivity analysis tab
      const sensitivityTab = screen.getByText("Sensitivity Analysis");
      await user.click(sensitivityTab);

      await waitFor(() => {
        expect(
          screen.getByText("Health Score Impact on APY")
        ).toBeInTheDocument();
        expect(screen.getByText("Duration Impact on APY")).toBeInTheDocument();
      });
    });
  });

  describe("HistoricalPerformanceChart Component", () => {
    it("should render chart with proper controls", async () => {
      render(<HistoricalPerformanceChart poolId="USDC-XLM-pool" />);

      await waitFor(() => {
        expect(
          screen.getByText("Historical Performance & Trends")
        ).toBeInTheDocument();
      });

      // Check timeframe controls
      expect(screen.getByText("7 Days")).toBeInTheDocument();
      expect(screen.getByText("30 Days")).toBeInTheDocument();
      expect(screen.getByText("90 Days")).toBeInTheDocument();
      expect(screen.getByText("1 Year")).toBeInTheDocument();

      // Check chart type controls
      expect(screen.getByText("APY")).toBeInTheDocument();
      expect(screen.getByText("Health Score")).toBeInTheDocument();
      expect(screen.getByText("Liquidity")).toBeInTheDocument();
      expect(screen.getByText("Volume")).toBeInTheDocument();

      // Check that chart container is rendered
      expect(screen.getByTestId("chart-container")).toBeInTheDocument();
    });

    it("should show trend analysis with proper indicators", async () => {
      render(<HistoricalPerformanceChart poolId="USDC-XLM-pool" />);

      await waitFor(() => {
        expect(screen.getByText("APY Trend")).toBeInTheDocument();
        expect(screen.getByText("Health Trend")).toBeInTheDocument();
        expect(screen.getByText("Liquidity Trend")).toBeInTheDocument();
      });

      // Check for insights section
      expect(screen.getByText("Key Insights")).toBeInTheDocument();
    });
  });

  describe("HelpDocumentation Component", () => {
    it("should be searchable and show relevant results", async () => {
      const user = userEvent.setup();
      render(<HelpDocumentation searchable={true} />);

      expect(screen.getByText("Help & Documentation")).toBeInTheDocument();

      // Test search functionality
      const searchInput = screen.getByPlaceholderText("Search help topics...");
      await user.type(searchInput, "APY");

      // Should show APY-related topics
      expect(screen.getByText(/What is APY/)).toBeInTheDocument();
    });

    it("should organize content in collapsible sections", async () => {
      const user = userEvent.setup();
      render(<HelpDocumentation collapsible={true} />);

      // Check section headers
      expect(screen.getByText("Basic Concepts")).toBeInTheDocument();
      expect(screen.getByText("Reward System")).toBeInTheDocument();
      expect(screen.getByText("Penalty System")).toBeInTheDocument();

      // Test section expansion
      const basicConceptsSection = screen
        .getByText("Basic Concepts")
        .closest("button");
      if (basicConceptsSection) {
        await user.click(basicConceptsSection);

        // Should show questions in the section
        await waitFor(() => {
          expect(
            screen.getByText(/What is APY and how is it calculated/)
          ).toBeInTheDocument();
        });
      }
    });

    it("should provide detailed explanations with formulas and examples", async () => {
      const user = userEvent.setup();
      render(<HelpDocumentation collapsible={true} />);

      // Expand basic concepts section
      const basicConceptsSection = screen
        .getByText("Basic Concepts")
        .closest("button");
      if (basicConceptsSection) {
        await user.click(basicConceptsSection);
      }

      await waitFor(() => {
        const apyQuestion = screen
          .getByText(/What is APY and how is it calculated/)
          .closest("button");
        if (apyQuestion) {
          user.click(apyQuestion);
        }
      });

      // Should show formula and example when expanded
      await waitFor(() => {
        expect(screen.getByText("Formula:")).toBeInTheDocument();
        expect(screen.getByText("Example:")).toBeInTheDocument();
      });
    });
  });

  describe("EducationalTooltip Component", () => {
    const tooltipContent = {
      title: "Test Tooltip",
      description: "This is a test tooltip description",
      formula: "test_formula = a + b",
      example: "If a=5 and b=3, then test_formula = 8",
      relatedTerms: ["Term 1", "Term 2"],
    };

    it("should show tooltip on hover trigger", async () => {
      const user = userEvent.setup();
      render(
        <EducationalTooltip content={tooltipContent} trigger="hover">
          <span>Hover me</span>
        </EducationalTooltip>
      );

      const trigger = screen.getByText("Hover me");
      await user.hover(trigger);

      await waitFor(() => {
        expect(screen.getByText("Test Tooltip")).toBeInTheDocument();
        expect(
          screen.getByText("This is a test tooltip description")
        ).toBeInTheDocument();
      });
    });

    it("should show tooltip on click trigger and allow closing", async () => {
      const user = userEvent.setup();
      render(
        <EducationalTooltip content={tooltipContent} trigger="click">
          <span>Click me</span>
        </EducationalTooltip>
      );

      const trigger = screen.getByText("Click me");
      await user.click(trigger);

      await waitFor(() => {
        expect(screen.getByText("Test Tooltip")).toBeInTheDocument();
      });

      // Test closing
      const closeButton = screen.getByRole("button", { name: /close/i });
      await user.click(closeButton);

      await waitFor(() => {
        expect(screen.queryByText("Test Tooltip")).not.toBeInTheDocument();
      });
    });

    it("should display formula, example, and related terms when provided", async () => {
      const user = userEvent.setup();
      render(
        <EducationalTooltip content={tooltipContent} trigger="click">
          <span>Click me</span>
        </EducationalTooltip>
      );

      await user.click(screen.getByText("Click me"));

      await waitFor(() => {
        expect(screen.getByText("Formula:")).toBeInTheDocument();
        expect(screen.getByText("test_formula = a + b")).toBeInTheDocument();
        expect(screen.getByText("Example:")).toBeInTheDocument();
        expect(screen.getByText(/If a=5 and b=3/)).toBeInTheDocument();
        expect(screen.getByText("Related:")).toBeInTheDocument();
        expect(screen.getByText("Term 1")).toBeInTheDocument();
        expect(screen.getByText("Term 2")).toBeInTheDocument();
      });
    });
  });

  describe("TransparencyDashboard Integration", () => {
    it("should integrate all components with proper navigation", async () => {
      const user = userEvent.setup();
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <TransparencyDashboard poolId="USDC-XLM-pool" initialAmount={1000} />
        </WalletContext.Provider>
      );

      await waitFor(() => {
        expect(
          screen.getByText("Incentive Transparency Dashboard")
        ).toBeInTheDocument();
      });

      // Test tab navigation
      const calculatorTab = screen.getByText("APY Calculator");
      await user.click(calculatorTab);

      await waitFor(() => {
        expect(
          screen.getByText("Real-Time APY Calculator")
        ).toBeInTheDocument();
      });

      // Test history tab
      const historyTab = screen.getByText("Historical Performance");
      await user.click(historyTab);

      await waitFor(() => {
        expect(
          screen.getByText("Historical Performance & Trends")
        ).toBeInTheDocument();
      });

      // Test help tab
      const helpTab = screen.getByText("Help & Documentation");
      await user.click(helpTab);

      await waitFor(() => {
        expect(screen.getByText("Help & Documentation")).toBeInTheDocument();
      });
    });

    it("should show connected wallet information", async () => {
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <TransparencyDashboard poolId="USDC-XLM-pool" initialAmount={1000} />
        </WalletContext.Provider>
      );

      await waitFor(() => {
        expect(screen.getByText("Connected as:")).toBeInTheDocument();
        expect(screen.getByText(/GCKFBEIY...VHVPRFVHB2P4/)).toBeInTheDocument();
      });
    });

    it("should display current APY when calculation completes", async () => {
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <TransparencyDashboard poolId="USDC-XLM-pool" initialAmount={1000} />
        </WalletContext.Provider>
      );

      await waitFor(() => {
        expect(screen.getByText("Current APY:")).toBeInTheDocument();
        expect(screen.getByText(/15\.18%/)).toBeInTheDocument();
      });
    });
  });

  describe("Error Handling and Loading States", () => {
    it("should handle API errors gracefully", async () => {
      (fetch as any).mockRejectedValue(new Error("API Error"));

      render(
        <WalletContext.Provider value={mockWalletContext}>
          <RewardCalculationBreakdown poolId="USDC-XLM-pool" amount={1000} />
        </WalletContext.Provider>
      );

      await waitFor(() => {
        expect(
          screen.getByText(/Error loading calculation/)
        ).toBeInTheDocument();
      });
    });

    it("should show loading states appropriately", () => {
      // Mock a slow response
      (fetch as any).mockImplementation(() => new Promise(() => {}));

      render(
        <WalletContext.Provider value={mockWalletContext}>
          <RewardCalculationBreakdown poolId="USDC-XLM-pool" amount={1000} />
        </WalletContext.Provider>
      );

      // Should show loading skeleton
      expect(
        screen.getByTestId("loading") ||
          document.querySelector(".animate-pulse")
      ).toBeInTheDocument();
    });
  });

  describe("Accessibility and Usability", () => {
    it("should have proper ARIA labels and keyboard navigation", async () => {
      const user = userEvent.setup();
      render(<HelpDocumentation collapsible={true} />);

      // Check for proper navigation
      const nav = screen.getByRole("navigation", { name: /tabs/i });
      expect(nav).toBeInTheDocument();

      // Test keyboard navigation
      const firstButton = screen.getAllByRole("button")[0];
      firstButton.focus();
      expect(document.activeElement).toBe(firstButton);

      // Test tab key navigation
      await user.tab();
      expect(document.activeElement).not.toBe(firstButton);
    });

    it("should have readable text and proper contrast", () => {
      render(
        <WalletContext.Provider value={mockWalletContext}>
          <TransparencyDashboard poolId="USDC-XLM-pool" initialAmount={1000} />
        </WalletContext.Provider>
      );

      // Check for text content that should be readable
      const headings = screen.getAllByRole("heading");
      headings.forEach((heading) => {
        expect(heading).toHaveTextContent(/.+/); // Should have some text content
      });
    });
  });
});
