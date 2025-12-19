import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import "@testing-library/jest-dom";
import PoolFilters from "../PoolFilters";
import { FilterOptions } from "../../types";

const mockOnFiltersChange = vi.fn();

describe("PoolFilters", () => {
  beforeEach(() => {
    mockOnFiltersChange.mockClear();
  });

  it("renders filter controls correctly", () => {
    render(<PoolFilters filters={{}} onFiltersChange={mockOnFiltersChange} />);

    expect(screen.getByText("Filter Pools")).toBeInTheDocument();
    expect(screen.getByText("APY Range (%)")).toBeInTheDocument();
    expect(screen.getByText("Min Liquidity ($)")).toBeInTheDocument();
    expect(screen.getByText("Corridor Importance")).toBeInTheDocument();
    expect(screen.getByText("Assets")).toBeInTheDocument();
  });

  it("handles APY range filter changes", async () => {
    render(<PoolFilters filters={{}} onFiltersChange={mockOnFiltersChange} />);

    const minAPYInput = screen.getByPlaceholderText("Min");
    await userEvent.type(minAPYInput, "10");

    expect(mockOnFiltersChange).toHaveBeenCalledWith({ minAPY: 10 });
  });

  it("handles corridor importance filter selection", async () => {
    render(<PoolFilters filters={{}} onFiltersChange={mockOnFiltersChange} />);

    const level5Button = screen.getByText("5");
    await userEvent.click(level5Button);

    expect(mockOnFiltersChange).toHaveBeenCalledWith({
      corridorImportance: [5],
    });
  });

  it("handles asset code filter selection", async () => {
    render(<PoolFilters filters={{}} onFiltersChange={mockOnFiltersChange} />);

    const usdcButton = screen.getByText("USDC");
    await userEvent.click(usdcButton);

    expect(mockOnFiltersChange).toHaveBeenCalledWith({
      assetCodes: ["USDC"],
    });
  });

  it("displays active filters correctly", () => {
    const filters: FilterOptions = {
      minAPY: 10,
      maxAPY: 20,
      minLiquidity: 100000,
      corridorImportance: [5, 8],
      assetCodes: ["USDC", "XLM"],
      hasUserPosition: true,
    };

    render(
      <PoolFilters filters={filters} onFiltersChange={mockOnFiltersChange} />
    );

    expect(screen.getByText("Active filters:")).toBeInTheDocument();
    expect(screen.getByText("Min APY: 10%")).toBeInTheDocument();
    expect(screen.getByText("Max APY: 20%")).toBeInTheDocument();
  });

  it("handles clear all filters", async () => {
    const filters: FilterOptions = {
      minAPY: 10,
      corridorImportance: [5],
    };

    render(
      <PoolFilters filters={filters} onFiltersChange={mockOnFiltersChange} />
    );

    const clearAllButton = screen.getByText("Clear All");
    await userEvent.click(clearAllButton);

    expect(mockOnFiltersChange).toHaveBeenCalledWith({});
  });
});
