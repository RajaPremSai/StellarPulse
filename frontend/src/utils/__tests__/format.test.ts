import { vi } from "vitest";
import {
  formatCurrency,
  formatPercentage,
  formatNumber,
  formatTimeAgo,
  formatAssetPair,
  getHealthScoreColor,
  getHealthScoreLabel,
  getAPYColor,
} from "../format";

describe("Format Utilities", () => {
  describe("formatCurrency", () => {
    it("formats small amounts correctly", () => {
      expect(formatCurrency(0)).toBe("$0.00");
      expect(formatCurrency(123.45)).toBe("$123.45");
      expect(formatCurrency(999.99)).toBe("$999.99");
    });

    it("formats thousands correctly", () => {
      expect(formatCurrency(1500)).toBe("$1.5K");
      expect(formatCurrency(12345)).toBe("$12.3K");
      expect(formatCurrency(999999)).toBe("$1000.0K");
    });

    it("formats millions correctly", () => {
      expect(formatCurrency(1500000)).toBe("$1.5M");
      expect(formatCurrency(12345678)).toBe("$12.3M");
      expect(formatCurrency(999999999)).toBe("$1000.0M");
    });

    it("formats billions correctly", () => {
      expect(formatCurrency(1500000000)).toBe("$1.5B");
      expect(formatCurrency(12345678901)).toBe("$12.3B");
    });

    it("respects custom decimals", () => {
      expect(formatCurrency(123.456, "USD", 3)).toBe("$123.456");
      expect(formatCurrency(123.456, "USD", 0)).toBe("$123");
    });
  });

  describe("formatPercentage", () => {
    it("formats percentages correctly", () => {
      expect(formatPercentage(15.234)).toBe("15.23%");
      expect(formatPercentage(0)).toBe("0.00%");
      expect(formatPercentage(100)).toBe("100.00%");
    });

    it("respects custom decimals", () => {
      expect(formatPercentage(15.234, 1)).toBe("15.2%");
      expect(formatPercentage(15.234, 0)).toBe("15%");
    });
  });

  describe("formatNumber", () => {
    it("formats numbers with appropriate suffixes", () => {
      expect(formatNumber(123)).toBe("123");
      expect(formatNumber(1500)).toBe("1.5K");
      expect(formatNumber(1500000)).toBe("1.5M");
      expect(formatNumber(1500000000)).toBe("1.5B");
    });

    it("respects decimal places", () => {
      expect(formatNumber(123.456, 2)).toBe("123.46");
      expect(formatNumber(1234.567, 1)).toBe("1.2K");
    });
  });

  describe("formatTimeAgo", () => {
    beforeAll(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2023-01-01T12:00:00Z"));
    });

    afterAll(() => {
      vi.useRealTimers();
    });

    it("formats recent times correctly", () => {
      expect(
        formatTimeAgo(new Date("2023-01-01T11:59:30Z").toISOString())
      ).toBe("Just now");
      expect(
        formatTimeAgo(new Date("2023-01-01T11:55:00Z").toISOString())
      ).toBe("5m ago");
      expect(
        formatTimeAgo(new Date("2023-01-01T10:00:00Z").toISOString())
      ).toBe("2h ago");
      expect(
        formatTimeAgo(new Date("2022-12-31T12:00:00Z").toISOString())
      ).toBe("1d ago");
    });
  });

  describe("formatAssetPair", () => {
    it("formats asset pairs correctly", () => {
      expect(formatAssetPair("USDC", "XLM")).toBe("USDC/XLM");
      expect(formatAssetPair("BTC", "ETH")).toBe("BTC/ETH");
    });
  });

  describe("getHealthScoreColor", () => {
    it("returns correct colors for different scores", () => {
      expect(getHealthScoreColor(9000)).toBe("text-green-600");
      expect(getHealthScoreColor(7000)).toBe("text-yellow-600");
      expect(getHealthScoreColor(5000)).toBe("text-orange-600");
      expect(getHealthScoreColor(3000)).toBe("text-red-600");
    });
  });

  describe("getHealthScoreLabel", () => {
    it("returns correct labels for different scores", () => {
      expect(getHealthScoreLabel(9000)).toBe("Excellent");
      expect(getHealthScoreLabel(7000)).toBe("Good");
      expect(getHealthScoreLabel(5000)).toBe("Fair");
      expect(getHealthScoreLabel(3000)).toBe("Poor");
    });
  });

  describe("getAPYColor", () => {
    it("returns correct colors for different APY values", () => {
      expect(getAPYColor(25)).toBe("text-green-600");
      expect(getAPYColor(15)).toBe("text-liquidity-600");
      expect(getAPYColor(7)).toBe("text-yellow-600");
      expect(getAPYColor(3)).toBe("text-gray-600");
    });
  });
});
