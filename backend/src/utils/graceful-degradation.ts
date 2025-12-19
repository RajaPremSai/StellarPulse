/**
 * Graceful Degradation Manager
 * Provides fallback mechanisms when services are unavailable
 */

import { logger } from "./logger";
import { CircuitBreaker, CircuitState } from "./circuit-breaker";

export enum ServiceStatus {
  HEALTHY = "HEALTHY",
  DEGRADED = "DEGRADED",
  UNAVAILABLE = "UNAVAILABLE",
}

export interface ServiceHealth {
  name: string;
  status: ServiceStatus;
  lastCheck: number;
  errorCount: number;
  responseTime: number;
  circuitBreakerState?: CircuitState;
}

export interface FallbackConfig {
  enableCache: boolean;
  cacheMaxAge: number;
  enableStaleData: boolean;
  staleDataMaxAge: number;
  enableMockData: boolean;
  enablePartialResponses: boolean;
}

export interface DegradationStrategy {
  name: string;
  condition: (health: Map<string, ServiceHealth>) => boolean;
  actions: Array<{
    service: string;
    fallback:
      | "CACHE"
      | "STALE_DATA"
      | "MOCK_DATA"
      | "PARTIAL_RESPONSE"
      | "DISABLE";
    priority: number;
  }>;
}

/**
 * Manages graceful degradation when external services fail
 */
export class GracefulDegradationManager {
  private serviceHealth: Map<string, ServiceHealth> = new Map();
  private cachedData: Map<
    string,
    { data: any; timestamp: number; maxAge: number }
  > = new Map();
  private staleData: Map<string, { data: any; timestamp: number }> = new Map();
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();
  private degradationStrategies: DegradationStrategy[] = [];

  constructor(private readonly config: FallbackConfig) {
    this.initializeDefaultStrategies();
  }

  /**
   * Initialize default degradation strategies
   */
  private initializeDefaultStrategies(): void {
    this.degradationStrategies = [
      {
        name: "stellar_network_degradation",
        condition: (health) => {
          const stellarHealth = health.get("stellar_indexer");
          return stellarHealth?.status === ServiceStatus.UNAVAILABLE;
        },
        actions: [
          { service: "stellar_indexer", fallback: "CACHE", priority: 1 },
          { service: "pool_metrics", fallback: "STALE_DATA", priority: 2 },
        ],
      },
      {
        name: "database_degradation",
        condition: (health) => {
          const dbHealth = health.get("database");
          return dbHealth?.status === ServiceStatus.UNAVAILABLE;
        },
        actions: [
          { service: "database", fallback: "CACHE", priority: 1 },
          {
            service: "user_positions",
            fallback: "PARTIAL_RESPONSE",
            priority: 2,
          },
        ],
      },
      {
        name: "contract_degradation",
        condition: (health) => {
          const contractHealth = health.get("soroban_contract");
          return contractHealth?.status === ServiceStatus.UNAVAILABLE;
        },
        actions: [
          { service: "soroban_contract", fallback: "MOCK_DATA", priority: 1 },
          { service: "reward_calculation", fallback: "CACHE", priority: 2 },
        ],
      },
      {
        name: "multiple_service_failure",
        condition: (health) => {
          const unavailableServices = Array.from(health.values()).filter(
            (h) => h.status === ServiceStatus.UNAVAILABLE
          ).length;
          return unavailableServices >= 2;
        },
        actions: [
          { service: "all", fallback: "CACHE", priority: 1 },
          { service: "all", fallback: "STALE_DATA", priority: 2 },
          { service: "all", fallback: "PARTIAL_RESPONSE", priority: 3 },
        ],
      },
    ];
  }

  /**
   * Update service health status
   */
  updateServiceHealth(
    serviceName: string,
    status: ServiceStatus,
    responseTime: number = 0,
    error?: Error
  ): void {
    const currentHealth = this.serviceHealth.get(serviceName) || {
      name: serviceName,
      status: ServiceStatus.HEALTHY,
      lastCheck: 0,
      errorCount: 0,
      responseTime: 0,
    };

    const updatedHealth: ServiceHealth = {
      ...currentHealth,
      status,
      lastCheck: Date.now(),
      responseTime,
      errorCount: error ? currentHealth.errorCount + 1 : 0,
    };

    // Update circuit breaker state if available
    const circuitBreaker = this.circuitBreakers.get(serviceName);
    if (circuitBreaker) {
      updatedHealth.circuitBreakerState = circuitBreaker.getStats().state;
    }

    this.serviceHealth.set(serviceName, updatedHealth);

    logger.info(`Service health updated: ${serviceName}`, {
      status,
      responseTime,
      errorCount: updatedHealth.errorCount,
      circuitBreakerState: updatedHealth.circuitBreakerState,
    });

    // Check if degradation strategies should be activated
    this.evaluateDegradationStrategies();
  }

  /**
   * Execute function with graceful degradation
   */
  async executeWithFallback<T>(
    serviceName: string,
    primaryFn: () => Promise<T>,
    fallbackOptions: {
      cacheKey?: string;
      mockData?: T;
      allowStale?: boolean;
      allowPartial?: boolean;
    } = {}
  ): Promise<T> {
    const startTime = Date.now();

    try {
      // Try primary function
      const result = await primaryFn();

      // Update health on success
      this.updateServiceHealth(
        serviceName,
        ServiceStatus.HEALTHY,
        Date.now() - startTime
      );

      // Cache successful result
      if (fallbackOptions.cacheKey && this.config.enableCache) {
        this.cacheData(
          fallbackOptions.cacheKey,
          result,
          this.config.cacheMaxAge
        );
      }

      return result;
    } catch (error) {
      logger.warn(`Primary function failed for service ${serviceName}:`, error);

      // Update health on failure
      this.updateServiceHealth(
        serviceName,
        ServiceStatus.UNAVAILABLE,
        Date.now() - startTime,
        error as Error
      );

      // Try fallback mechanisms
      return await this.tryFallbacks(
        serviceName,
        fallbackOptions,
        error as Error
      );
    }
  }

  /**
   * Try various fallback mechanisms
   */
  private async tryFallbacks<T>(
    serviceName: string,
    options: {
      cacheKey?: string;
      mockData?: T;
      allowStale?: boolean;
      allowPartial?: boolean;
    },
    originalError: Error
  ): Promise<T> {
    // Try cached data first
    if (options.cacheKey && this.config.enableCache) {
      const cachedResult = this.getCachedData<T>(options.cacheKey);
      if (cachedResult) {
        logger.info(`Using cached data for ${serviceName}`, {
          cacheKey: options.cacheKey,
        });
        return cachedResult;
      }
    }

    // Try stale data if allowed
    if (options.cacheKey && options.allowStale && this.config.enableStaleData) {
      const staleResult = this.getStaleData<T>(options.cacheKey);
      if (staleResult) {
        logger.info(`Using stale data for ${serviceName}`, {
          cacheKey: options.cacheKey,
        });
        return staleResult;
      }
    }

    // Try mock data if available and enabled
    if (options.mockData && this.config.enableMockData) {
      logger.info(`Using mock data for ${serviceName}`);
      return options.mockData;
    }

    // If partial responses are allowed, return a degraded response
    if (options.allowPartial && this.config.enablePartialResponses) {
      logger.info(`Returning partial response for ${serviceName}`);
      return this.createPartialResponse<T>(serviceName);
    }

    // All fallbacks failed, throw original error
    throw originalError;
  }

  /**
   * Cache data with expiration
   */
  private cacheData(key: string, data: any, maxAge: number): void {
    this.cachedData.set(key, {
      data,
      timestamp: Date.now(),
      maxAge,
    });

    // Also store as stale data for future use
    this.staleData.set(key, {
      data,
      timestamp: Date.now(),
    });
  }

  /**
   * Get cached data if not expired
   */
  private getCachedData<T>(key: string): T | null {
    const cached = this.cachedData.get(key);
    if (!cached) return null;

    const age = Date.now() - cached.timestamp;
    if (age > cached.maxAge) {
      this.cachedData.delete(key);
      return null;
    }

    return cached.data as T;
  }

  /**
   * Get stale data (expired cache)
   */
  private getStaleData<T>(key: string): T | null {
    const stale = this.staleData.get(key);
    if (!stale) return null;

    const age = Date.now() - stale.timestamp;
    if (age > this.config.staleDataMaxAge) {
      this.staleData.delete(key);
      return null;
    }

    return stale.data as T;
  }

  /**
   * Create a partial response when full data is unavailable
   */
  private createPartialResponse<T>(serviceName: string): T {
    // This would be customized based on the service and expected response type
    const partialResponses: Record<string, any> = {
      stellar_indexer: {
        pools: [],
        message: "Pool data temporarily unavailable",
        degraded: true,
      },
      database: {
        positions: [],
        message: "Position data temporarily unavailable",
        degraded: true,
      },
      soroban_contract: {
        rewards: "0",
        message: "Reward calculation temporarily unavailable",
        degraded: true,
      },
    };

    return (
      partialResponses[serviceName] ||
      ({
        message: "Service temporarily unavailable",
        degraded: true,
      } as T)
    );
  }

  /**
   * Evaluate and activate degradation strategies
   */
  private evaluateDegradationStrategies(): void {
    for (const strategy of this.degradationStrategies) {
      if (strategy.condition(this.serviceHealth)) {
        logger.warn(`Activating degradation strategy: ${strategy.name}`, {
          actions: strategy.actions,
        });

        // Execute strategy actions
        for (const action of strategy.actions.sort(
          (a, b) => a.priority - b.priority
        )) {
          this.executeStrategyAction(action);
        }
      }
    }
  }

  /**
   * Execute a specific degradation strategy action
   */
  private executeStrategyAction(action: {
    service: string;
    fallback:
      | "CACHE"
      | "STALE_DATA"
      | "MOCK_DATA"
      | "PARTIAL_RESPONSE"
      | "DISABLE";
    priority: number;
  }): void {
    logger.info(`Executing degradation action`, action);

    // Implementation would depend on the specific action type
    // This is where you'd configure services to use fallback mechanisms
  }

  /**
   * Get overall system health
   */
  getSystemHealth(): {
    status: ServiceStatus;
    services: ServiceHealth[];
    degradationActive: boolean;
  } {
    const services = Array.from(this.serviceHealth.values());
    const unavailableCount = services.filter(
      (s) => s.status === ServiceStatus.UNAVAILABLE
    ).length;
    const degradedCount = services.filter(
      (s) => s.status === ServiceStatus.DEGRADED
    ).length;

    let overallStatus: ServiceStatus;
    if (unavailableCount > services.length / 2) {
      overallStatus = ServiceStatus.UNAVAILABLE;
    } else if (unavailableCount > 0 || degradedCount > 0) {
      overallStatus = ServiceStatus.DEGRADED;
    } else {
      overallStatus = ServiceStatus.HEALTHY;
    }

    return {
      status: overallStatus,
      services,
      degradationActive: overallStatus !== ServiceStatus.HEALTHY,
    };
  }

  /**
   * Register a circuit breaker for a service
   */
  registerCircuitBreaker(
    serviceName: string,
    circuitBreaker: CircuitBreaker
  ): void {
    this.circuitBreakers.set(serviceName, circuitBreaker);
  }

  /**
   * Clear all cached data
   */
  clearCache(): void {
    this.cachedData.clear();
    logger.info("All cached data cleared");
  }

  /**
   * Clear stale data
   */
  clearStaleData(): void {
    this.staleData.clear();
    logger.info("All stale data cleared");
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    cacheSize: number;
    staleDataSize: number;
    hitRate: number;
  } {
    // This would track cache hits/misses in a real implementation
    return {
      cacheSize: this.cachedData.size,
      staleDataSize: this.staleData.size,
      hitRate: 0, // Would be calculated from actual usage stats
    };
  }
}
