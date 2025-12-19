import React from "react";
import { XIcon } from "lucide-react";
import { FilterOptions } from "../types";

interface PoolFiltersProps {
  filters: FilterOptions;
  onFiltersChange: (filters: FilterOptions) => void;
}

const PoolFilters: React.FC<PoolFiltersProps> = ({
  filters,
  onFiltersChange,
}) => {
  const updateFilter = (key: keyof FilterOptions, value: any) => {
    onFiltersChange({
      ...filters,
      [key]: value,
    });
  };

  const clearFilters = () => {
    onFiltersChange({});
  };

  const hasActiveFilters = Object.values(filters).some(
    (value) =>
      value !== undefined &&
      value !== null &&
      (Array.isArray(value) ? value.length > 0 : true)
  );

  return (
    <div className="bg-gray-50 rounded-lg p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium text-gray-900">Filter Pools</h4>
        {hasActiveFilters && (
          <button
            onClick={clearFilters}
            className="text-sm text-stellar-600 hover:text-stellar-700 font-medium"
          >
            Clear All
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* APY Range */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-gray-700">
            APY Range (%)
          </label>
          <div className="flex gap-2">
            <input
              type="number"
              placeholder="Min"
              value={filters.minAPY || ""}
              onChange={(e) =>
                updateFilter(
                  "minAPY",
                  e.target.value ? Number(e.target.value) : undefined
                )
              }
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-stellar-500 focus:border-stellar-500"
            />
            <input
              type="number"
              placeholder="Max"
              value={filters.maxAPY || ""}
              onChange={(e) =>
                updateFilter(
                  "maxAPY",
                  e.target.value ? Number(e.target.value) : undefined
                )
              }
              className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-stellar-500 focus:border-stellar-500"
            />
          </div>
        </div>

        {/* Minimum Liquidity */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-gray-700">
            Min Liquidity ($)
          </label>
          <input
            type="number"
            placeholder="e.g. 100000"
            value={filters.minLiquidity || ""}
            onChange={(e) =>
              updateFilter(
                "minLiquidity",
                e.target.value ? Number(e.target.value) : undefined
              )
            }
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:ring-2 focus:ring-stellar-500 focus:border-stellar-500"
          />
        </div>

        {/* Corridor Importance */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-gray-700">
            Corridor Importance
          </label>
          <div className="flex flex-wrap gap-1">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((level) => (
              <button
                key={level}
                onClick={() => {
                  const current = filters.corridorImportance || [];
                  const updated = current.includes(level)
                    ? current.filter((l) => l !== level)
                    : [...current, level];
                  updateFilter(
                    "corridorImportance",
                    updated.length > 0 ? updated : undefined
                  );
                }}
                className={`px-2 py-1 text-xs rounded ${
                  (filters.corridorImportance || []).includes(level)
                    ? "bg-stellar-600 text-white"
                    : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {level}
              </button>
            ))}
          </div>
        </div>

        {/* Asset Codes */}
        <div className="space-y-2">
          <label className="text-xs font-medium text-gray-700">Assets</label>
          <div className="flex flex-wrap gap-1">
            {["XLM", "USDC", "EURC", "BTC", "ETH"].map((asset) => (
              <button
                key={asset}
                onClick={() => {
                  const current = filters.assetCodes || [];
                  const updated = current.includes(asset)
                    ? current.filter((a) => a !== asset)
                    : [...current, asset];
                  updateFilter(
                    "assetCodes",
                    updated.length > 0 ? updated : undefined
                  );
                }}
                className={`px-2 py-1 text-xs rounded ${
                  (filters.assetCodes || []).includes(asset)
                    ? "bg-liquidity-600 text-white"
                    : "bg-white border border-gray-300 text-gray-700 hover:bg-gray-50"
                }`}
              >
                {asset}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Additional Filters */}
      <div className="flex items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input
            type="checkbox"
            checked={filters.hasUserPosition || false}
            onChange={(e) =>
              updateFilter("hasUserPosition", e.target.checked || undefined)
            }
            className="rounded border-gray-300 text-stellar-600 focus:ring-stellar-500"
          />
          Show only my positions
        </label>
      </div>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-200">
          <span className="text-xs text-gray-500">Active filters:</span>

          {filters.minAPY && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-stellar-100 text-stellar-700 text-xs rounded">
              Min APY: {filters.minAPY}%
              <button onClick={() => updateFilter("minAPY", undefined)}>
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          )}

          {filters.maxAPY && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-stellar-100 text-stellar-700 text-xs rounded">
              Max APY: {filters.maxAPY}%
              <button onClick={() => updateFilter("maxAPY", undefined)}>
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          )}

          {filters.minLiquidity && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-stellar-100 text-stellar-700 text-xs rounded">
              Min Liquidity: ${filters.minLiquidity.toLocaleString()}
              <button onClick={() => updateFilter("minLiquidity", undefined)}>
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          )}

          {filters.corridorImportance &&
            filters.corridorImportance.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-1 bg-stellar-100 text-stellar-700 text-xs rounded">
                Corridor: {filters.corridorImportance.join(", ")}
                <button
                  onClick={() => updateFilter("corridorImportance", undefined)}
                >
                  <XIcon className="h-3 w-3" />
                </button>
              </span>
            )}

          {filters.assetCodes && filters.assetCodes.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-liquidity-100 text-liquidity-700 text-xs rounded">
              Assets: {filters.assetCodes.join(", ")}
              <button onClick={() => updateFilter("assetCodes", undefined)}>
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          )}

          {filters.hasUserPosition && (
            <span className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded">
              My positions only
              <button
                onClick={() => updateFilter("hasUserPosition", undefined)}
              >
                <XIcon className="h-3 w-3" />
              </button>
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default PoolFilters;
