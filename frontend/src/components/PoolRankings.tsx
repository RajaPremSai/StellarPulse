import React, { useState, useMemo } from "react";
import {
  ChevronUpIcon,
  ChevronDownIcon,
  FilterIcon,
  SearchIcon,
} from "lucide-react";
import { PoolData, SortOption, FilterOptions } from "../types";
import {
  formatCurrency,
  formatPercentage,
  formatAssetPair,
  getHealthScoreColor,
  getHealthScoreLabel,
  getAPYColor,
} from "../utils/format";
import PoolFilters from "./PoolFilters";

interface PoolRankingsProps {
  pools: PoolData[];
  onPoolSelect: (poolId: string) => void;
  onAddLiquidity: (poolId: string) => void;
  loading?: boolean;
}

const PoolRankings: React.FC<PoolRankingsProps> = ({
  pools,
  onPoolSelect,
  onAddLiquidity,
  loading = false,
}) => {
  const [sortBy, setSortBy] = useState<SortOption>({
    key: "currentAPY",
    label: "APY",
    direction: "desc",
  });
  const [filters, setFilters] = useState<FilterOptions>({});
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  const sortOptions: SortOption[] = [
    { key: "currentAPY", label: "APY", direction: "desc" },
    { key: "liquidityDepth", label: "Liquidity", direction: "desc" },
    { key: "volume24h", label: "24h Volume", direction: "desc" },
    { key: "healthScore", label: "Health Score", direction: "desc" },
    {
      key: "corridorImportance",
      label: "Corridor Importance",
      direction: "desc",
    },
  ];

  const filteredAndSortedPools = useMemo(() => {
    let filtered = pools.filter((pool) => {
      // Search filter
      if (searchTerm) {
        const searchLower = searchTerm.toLowerCase();
        const assetPairStr = formatAssetPair(
          pool.assetPair.assetACode,
          pool.assetPair.assetBCode
        ).toLowerCase();
        if (!assetPairStr.includes(searchLower)) {
          return false;
        }
      }

      // APY filters
      if (filters.minAPY && pool.currentAPY < filters.minAPY) return false;
      if (filters.maxAPY && pool.currentAPY > filters.maxAPY) return false;

      // Liquidity filter
      if (filters.minLiquidity && pool.liquidityDepth < filters.minLiquidity)
        return false;

      // Corridor importance filter
      if (filters.corridorImportance && filters.corridorImportance.length > 0) {
        if (!filters.corridorImportance.includes(pool.corridorImportance))
          return false;
      }

      // Asset codes filter
      if (filters.assetCodes && filters.assetCodes.length > 0) {
        const hasAsset = filters.assetCodes.some(
          (code) =>
            pool.assetPair.assetACode === code ||
            pool.assetPair.assetBCode === code
        );
        if (!hasAsset) return false;
      }

      // User position filter
      if (filters.hasUserPosition && !pool.userPosition) return false;

      return true;
    });

    // Sort
    filtered.sort((a, b) => {
      const aValue = a[sortBy.key] as number;
      const bValue = b[sortBy.key] as number;

      if (sortBy.direction === "asc") {
        return aValue - bValue;
      } else {
        return bValue - aValue;
      }
    });

    return filtered;
  }, [pools, sortBy, filters, searchTerm]);

  const handleSort = (option: SortOption) => {
    if (sortBy.key === option.key) {
      setSortBy({
        ...option,
        direction: sortBy.direction === "asc" ? "desc" : "asc",
      });
    } else {
      setSortBy(option);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-lg shadow-sm border border-gray-200">
        <div className="p-6">
          <div className="animate-pulse space-y-4">
            <div className="h-4 bg-gray-200 rounded w-1/4"></div>
            <div className="space-y-3">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="h-16 bg-gray-100 rounded"></div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-sm border border-gray-200">
      <div className="p-6 border-b border-gray-200">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <h3 className="text-lg font-semibold text-gray-900">
            Pool Rankings ({filteredAndSortedPools.length})
          </h3>

          <div className="flex items-center gap-3">
            {/* Search */}
            <div className="relative">
              <SearchIcon className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <input
                type="text"
                placeholder="Search pools..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10 pr-4 py-2 border border-gray-300 rounded-md text-sm focus:ring-2 focus:ring-stellar-500 focus:border-stellar-500"
              />
            </div>

            {/* Filter Toggle */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md border ${
                showFilters
                  ? "bg-stellar-50 border-stellar-200 text-stellar-700"
                  : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              <FilterIcon className="h-4 w-4" />
              Filters
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="mt-4">
            <PoolFilters filters={filters} onFiltersChange={setFilters} />
          </div>
        )}
      </div>

      <div className="overflow-x-auto">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Pool
              </th>
              {sortOptions.map((option) => (
                <th
                  key={option.key}
                  className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider cursor-pointer hover:bg-gray-100"
                  onClick={() => handleSort(option)}
                >
                  <div className="flex items-center gap-1">
                    {option.label}
                    {sortBy.key === option.key &&
                      (sortBy.direction === "asc" ? (
                        <ChevronUpIcon className="h-4 w-4" />
                      ) : (
                        <ChevronDownIcon className="h-4 w-4" />
                      ))}
                  </div>
                </th>
              ))}
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Status
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredAndSortedPools.map((pool, index) => (
              <tr
                key={pool.id}
                className="hover:bg-gray-50 cursor-pointer transition-colors"
                onClick={() => onPoolSelect(pool.id)}
              >
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 w-8 h-8 bg-stellar-100 rounded-full flex items-center justify-center text-stellar-700 font-semibold text-sm mr-3">
                      {index + 1}
                    </div>
                    <div>
                      <div className="text-sm font-medium text-gray-900">
                        {formatAssetPair(
                          pool.assetPair.assetACode,
                          pool.assetPair.assetBCode
                        )}
                      </div>
                      {pool.userPosition && (
                        <div className="text-xs text-liquidity-600 font-medium">
                          Your Position:{" "}
                          {formatCurrency(pool.userPosition.amount)}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div
                    className={`text-sm font-semibold ${getAPYColor(
                      pool.currentAPY
                    )}`}
                  >
                    {formatPercentage(pool.currentAPY)}
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-900">
                    {formatCurrency(pool.liquidityDepth)}
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="text-sm text-gray-900">
                    {formatCurrency(pool.volume24h)}
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-2">
                    <div
                      className={`text-sm font-medium ${getHealthScoreColor(
                        pool.healthScore
                      )}`}
                    >
                      {(pool.healthScore / 100).toFixed(1)}
                    </div>
                    <div className="text-xs text-gray-500">
                      {getHealthScoreLabel(pool.healthScore)}
                    </div>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center">
                    <div
                      className="flex-shrink-0 w-2 h-2 rounded-full mr-2"
                      style={{
                        backgroundColor: `hsl(${
                          pool.corridorImportance * 36
                        }, 70%, 50%)`,
                      }}
                    ></div>
                    <span className="text-sm text-gray-900">
                      {pool.corridorImportance}/10
                    </span>
                  </div>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <span
                    className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                      pool.active
                        ? "bg-green-100 text-green-800"
                        : "bg-red-100 text-red-800"
                    }`}
                  >
                    {pool.active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-6 py-4 whitespace-nowrap">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddLiquidity(pool.id);
                    }}
                    className="px-3 py-1 bg-stellar-600 text-white text-xs font-medium rounded-md hover:bg-stellar-700 transition-colors"
                    disabled={!pool.active}
                  >
                    Add Liquidity
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {filteredAndSortedPools.length === 0 && (
          <div className="text-center py-12">
            <div className="text-gray-500 text-sm">
              {pools.length === 0
                ? "No pools available"
                : "No pools match your current filters"}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default PoolRankings;
