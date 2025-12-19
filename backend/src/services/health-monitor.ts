/**
 * Health Monitoring Service
 * Monitors system health and coordinates error handling components
 */

import { logger } from "../utils/logger";
import { CircuitBreaker } from "../utils/circuit-breaker";
import {
  GracefulDegradationManager,
  ServiceStatus,
} from "../utils/graceful-degradation";
import { SystemError, ErrorFactory } from "../utils/error-types";
import { StellarIndexer } from "./stellar-indexer";
import { MetricsSubmissionService } from "./metrics-submission";

export interface HealthCheckResult {
  service: string;
  status: "healthy" | "degraded" | "unhealthy";
  responseTime: number;
  lastCheck: Date;
  error?: string;
  details?: any;
}

export interface SystemHealthReport {
  overall: "healthy" | "degraded" | "unhealthy";
  services: HealthCheckResult[];
  circuitBreakers: Array<{
    name: string;
    state: string;
    stats: any;
  }>;
  degradationActive: boolean;
  recommendations: string[];
  timestamp: Date;
}

export interface AlertConfig {
  enableAlerts: boolean;
  alertThresholds: {
    responseTime: number;
    errorRate: number;
    consecutiveFailures: number;
  };
  alertChannels: Array<"log" | "webhook" | "email">;
  webhookUrl?: string;
}

/**
 * Monitors system health and coordinates error handling
 */
export class HealthMonitorService {
  private services: Map<string, any> = new Map();
  private circuitBreakers: Map<string, CircuitBreaker> = new Map();
  private degradationManager: GracefulDegradationManager;
  private healthCheckInterval: NodeJS.Timeout | null = null;
  private lastHealthReport: SystemHealthReport | null = null;
  private alertHistory: Array<{
    timestamp: Date;
    message: string;
    severity: string;
  }> = [];

  constructor(
    private readonly config: {
      checkInterval: number; // milliseconds
      alertConfig: AlertConfig;
    }
  ) {
    this.degradationManager = new GracefulDegradationManager({
      enableCache: true,
      cacheMaxAge: 300000, // 5 minutes
      enableStaleData: true,
      staleDataMaxAge: 1800000, // 30 minutes
      enableMockData: true,
      enablePartialResponses: true,
    });

    this.startHealthMonitoring();
  }

  /**
   * Register a service for health monitoring
   */
  registerService(
    name: string,
    service: any,
    healthCheckFn?: () => Promise<any>
  ): void {
    this.services.set(name, {
      instance: service,
      healthCheck: healthCheckFn || this.createDefaultHealthCheck(service),
      lastResult: null,
    });

    logger.info(`Registered service for health monitoring: ${name}`);
  }

  /**
   * Register a circuit breaker for monitoring
   */
  registerCircuitBreaker(name: string, circuitBreaker: CircuitBreaker): void {
    this.circuitBreakers.set(name, circuitBreaker);
    this.degradationManager.registerCircuitBreaker(name, circuitBreaker);

    logger.info(`Registered circuit breaker for monitoring: ${name}`);
  }

  /**
   * Start health monitoring
   */
  private startHealthMonitoring(): void {
    this.healthCheckInterval = setInterval(async () => {
      try {
        await this.performHealthChecks();
      } catch (error) {
        logger.error("Health monitoring error:", error);
      }
    }, this.config.checkInterval);

    logger.info("Health monitoring started", {
      interval: this.config.checkInterval,
      alertsEnabled: this.config.alertConfig.enableAlerts,
    });
  }

  /**
   * Perform health checks on all registered services
   */
  private async performHealthChecks(): Promise<void> {
    const healthResults: HealthCheckResult[] = [];
    const recommendations: string[] = [];

    // Check each registered service
    for (const [serviceName, serviceConfig] of this.services.entries()) {
      const result = await this.checkServiceHealth(serviceName, serviceConfig);
      healthResults.push(result);

      // Update degradation manager
      const status = this.mapHealthStatus(result.status);
      this.degradationManager.updateServiceHealth(
        serviceName,
        status,
        result.responseTime
      );

      // Generate recommendations
      if (result.status !== "healthy") {
        recommendations.push(
          ...this.generateRecommendations(serviceName, result)
        );
      }
    }

    // Get circuit breaker states
    const circuitBreakerStates = Array.from(this.circuitBreakers.entries()).map(
      ([name, cb]) => ({
        name,
        state: cb.getStats().state,
        stats: cb.getStats(),
      })
    );

    // Determine overall system health
    const overallHealth = this.determineOverallHealth(healthResults);
    const degradationActive =
      this.degradationManager.getSystemHealth().degradationActive;

    // Create health report
    const healthReport: SystemHealthReport = {
      overall: overallHealth,
      services: healthResults,
      circuitBreakers: circuitBreakerStates,
      degradationActive,
      recommendations,
      timestamp: new Date(),
    };

    this.lastHealthReport = healthReport;

    // Check for alerts
    if (this.config.alertConfig.enableAlerts) {
      await this.checkAlerts(healthReport);
    }

    // Log health status
    logger.info("Health check completed", {
      overall: overallHealth,
      servicesChecked: healthResults.length,
      degradationActive,
      recommendations: recommendations.length,
    });
  }

  /**
   * Check individual service health
   */
  private async checkServiceHealth(
    serviceName: string,
    serviceConfig: any
  ): Promise<HealthCheckResult> {
    const startTime = Date.now();

    try {
      await serviceConfig.healthCheck();

      const responseTime = Date.now() - startTime;
      const result: HealthCheckResult = {
        service: serviceName,
        status: responseTime > 5000 ? "degraded" : "healthy",
        responseTime,
        lastCheck: new Date(),
      };

      serviceConfig.lastResult = result;
      return result;
    } catch (error) {
      const responseTime = Date.now() - startTime;
      const result: HealthCheckResult = {
        service: serviceName,
        status: "unhealthy",
        responseTime,
        lastCheck: new Date(),
        error: (error as Error).message,
        details: error,
      };

      serviceConfig.lastResult = result;
      return result;
    }
  }

  /**
   * Create default health check for a service
   */
  private createDefaultHealthCheck(service: any): () => Promise<any> {
    return async () => {
      // Try to call a health check method if it exists
      if (typeof service.getHealthStatus === "function") {
        return await service.getHealthStatus();
      }

      // For Stellar indexer, try a simple operation
      if (service instanceof StellarIndexer) {
        // This would be a simple server info call
        return Promise.resolve({ status: "ok" });
      }

      // For metrics submission service, check if it's healthy
      if (service instanceof MetricsSubmissionService) {
        return Promise.resolve({
          healthy: service.isHealthy(),
          stats: service.getStats(),
        });
      }

      // Default: assume healthy if service exists
      return Promise.resolve({ status: "ok" });
    };
  }

  /**
   * Map health status to service status
   */
  private mapHealthStatus(
    status: "healthy" | "degraded" | "unhealthy"
  ): ServiceStatus {
    switch (status) {
      case "healthy":
        return ServiceStatus.HEALTHY;
      case "degraded":
        return ServiceStatus.DEGRADED;
      case "unhealthy":
        return ServiceStatus.UNAVAILABLE;
    }
  }

  /**
   * Determine overall system health
   */
  private determineOverallHealth(
    results: HealthCheckResult[]
  ): "healthy" | "degraded" | "unhealthy" {
    const unhealthyCount = results.filter(
      (r) => r.status === "unhealthy"
    ).length;
    const degradedCount = results.filter((r) => r.status === "degraded").length;

    if (unhealthyCount > results.length / 2) {
      return "unhealthy";
    } else if (unhealthyCount > 0 || degradedCount > 0) {
      return "degraded";
    } else {
      return "healthy";
    }
  }

  /**
   * Generate recommendations based on service health
   */
  private generateRecommendations(
    serviceName: string,
    result: HealthCheckResult
  ): string[] {
    const recommendations: string[] = [];

    if (result.status === "unhealthy") {
      recommendations.push(
        `Service ${serviceName} is unhealthy: ${result.error}`
      );
      recommendations.push(`Consider restarting ${serviceName} service`);
      recommendations.push(
        `Check ${serviceName} configuration and dependencies`
      );
    } else if (result.status === "degraded") {
      recommendations.push(
        `Service ${serviceName} is responding slowly (${result.responseTime}ms)`
      );
      recommendations.push(`Monitor ${serviceName} resource usage`);

      if (result.responseTime > 10000) {
        recommendations.push(`Consider scaling ${serviceName} service`);
      }
    }

    return recommendations;
  }

  /**
   * Check for alert conditions
   */
  private async checkAlerts(healthReport: SystemHealthReport): Promise<void> {
    const alerts: string[] = [];

    // Check overall system health
    if (healthReport.overall === "unhealthy") {
      alerts.push("CRITICAL: System is unhealthy - multiple services failing");
    } else if (healthReport.overall === "degraded") {
      alerts.push(
        "WARNING: System is degraded - some services experiencing issues"
      );
    }

    // Check individual services
    for (const service of healthReport.services) {
      if (service.status === "unhealthy") {
        alerts.push(
          `CRITICAL: Service ${service.service} is unhealthy: ${service.error}`
        );
      } else if (
        service.responseTime >
        this.config.alertConfig.alertThresholds.responseTime
      ) {
        alerts.push(
          `WARNING: Service ${service.service} response time is high: ${service.responseTime}ms`
        );
      }
    }

    // Check circuit breakers
    for (const cb of healthReport.circuitBreakers) {
      if (cb.state === "OPEN") {
        alerts.push(
          `WARNING: Circuit breaker ${cb.name} is OPEN - service protection active`
        );
      }
    }

    // Send alerts
    for (const alert of alerts) {
      await this.sendAlert(
        alert,
        alert.startsWith("CRITICAL") ? "critical" : "warning"
      );
    }
  }

  /**
   * Send alert through configured channels
   */
  private async sendAlert(
    message: string,
    severity: "critical" | "warning" | "info"
  ): Promise<void> {
    // Add to alert history
    this.alertHistory.push({
      timestamp: new Date(),
      message,
      severity,
    });

    // Keep only last 100 alerts
    if (this.alertHistory.length > 100) {
      this.alertHistory = this.alertHistory.slice(-100);
    }

    // Send through configured channels
    for (const channel of this.config.alertConfig.alertChannels) {
      try {
        switch (channel) {
          case "log":
            if (severity === "critical") {
              logger.error(`ALERT: ${message}`);
            } else {
              logger.warn(`ALERT: ${message}`);
            }
            break;

          case "webhook":
            if (this.config.alertConfig.webhookUrl) {
              await this.sendWebhookAlert(message, severity);
            }
            break;

          case "email":
            // Email integration would go here
            logger.info(`Email alert would be sent: ${message}`);
            break;
        }
      } catch (error) {
        logger.error(`Failed to send alert via ${channel}:`, error);
      }
    }
  }

  /**
   * Send webhook alert
   */
  private async sendWebhookAlert(
    message: string,
    severity: string
  ): Promise<void> {
    if (!this.config.alertConfig.webhookUrl) return;

    const payload = {
      timestamp: new Date().toISOString(),
      severity,
      message,
      service: "stellar-liquidity-engine",
      healthReport: this.lastHealthReport,
    };

    // This would use fetch or axios in a real implementation
    logger.info("Webhook alert payload prepared", payload);
  }

  /**
   * Get current health report
   */
  getCurrentHealthReport(): SystemHealthReport | null {
    return this.lastHealthReport;
  }

  /**
   * Get alert history
   */
  getAlertHistory(
    limit: number = 50
  ): Array<{ timestamp: Date; message: string; severity: string }> {
    return this.alertHistory.slice(-limit);
  }

  /**
   * Force health check
   */
  async forceHealthCheck(): Promise<SystemHealthReport> {
    await this.performHealthChecks();
    return this.lastHealthReport!;
  }

  /**
   * Get degradation manager for manual control
   */
  getDegradationManager(): GracefulDegradationManager {
    return this.degradationManager;
  }

  /**
   * Simulate service failure for testing
   */
  simulateServiceFailure(serviceName: string, duration: number = 30000): void {
    const service = this.services.get(serviceName);
    if (!service) return;

    const originalHealthCheck = service.healthCheck;

    // Replace with failing health check
    service.healthCheck = () => Promise.reject(new Error("Simulated failure"));

    // Restore after duration
    setTimeout(() => {
      service.healthCheck = originalHealthCheck;
      logger.info(`Restored service ${serviceName} after simulated failure`);
    }, duration);

    logger.warn(
      `Simulating failure for service ${serviceName} for ${duration}ms`
    );
  }

  /**
   * Cleanup resources
   */
  destroy(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
    }

    // Cleanup services
    for (const [name, serviceConfig] of this.services.entries()) {
      if (typeof serviceConfig.instance.destroy === "function") {
        serviceConfig.instance.destroy();
      }
    }

    logger.info("Health monitor service destroyed");
  }
}
