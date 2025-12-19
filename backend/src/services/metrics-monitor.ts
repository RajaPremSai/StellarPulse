import { EventEmitter } from "events";
import { logger } from "../utils/logger";
import { SubmissionStats } from "./metrics-submission";

export interface MonitoringConfig {
  healthCheckInterval: number;
  alertThresholds: {
    consecutiveFailures: number;
    failureRate: number;
    queueBacklog: number;
    responseTime: number;
  };
  retentionPeriod: number;
}

export interface HealthMetric {
  timestamp: Date;
  metric: string;
  value: number;
  status: "healthy" | "warning" | "critical";
  details?: any;
}

export interface Alert {
  id: string;
  timestamp: Date;
  severity: "warning" | "critical";
  message: string;
  metric: string;
  value: number;
  threshold: number;
  resolved: boolean;
  resolvedAt?: Date;
}

export interface SystemHealth {
  overall: "healthy" | "degraded" | "critical";
  submissionService: "healthy" | "degraded" | "critical";
  keyManagement: "healthy" | "degraded" | "critical";
  networkConnectivity: "healthy" | "degraded" | "critical";
  lastUpdate: Date;
  metrics: HealthMetric[];
  activeAlerts: Alert[];
}

/**
 * Monitoring service for metrics submission system health and alerting
 */
export class MetricsMonitoringService extends EventEmitter {
  private config: MonitoringConfig;
  private healthMetrics: HealthMetric[] = [];
  private alerts: Map<string, Alert> = new Map();
  private monitoringInterval: NodeJS.Timeout | null = null;
  private isMonitoring: boolean = false;

  constructor(config: MonitoringConfig) {
    super();
    this.config = config;

    logger.info("MetricsMonitoringService initialized", {
      healthCheckInterval: config.healthCheckInterval,
      alertThresholds: config.alertThresholds,
    });
  }

  /**
   * Start monitoring services
   */
  public startMonitoring(): void {
    if (this.isMonitoring) {
      logger.warn("Monitoring already started");
      return;
    }

    this.isMonitoring = true;
    this.monitoringInterval = setInterval(
      () => this.performHealthCheck(),
      this.config.healthCheckInterval
    );

    logger.info("Metrics monitoring started", {
      interval: this.config.healthCheckInterval,
    });

    // Perform initial health check
    this.performHealthCheck();
  }

  /**
   * Stop monitoring services
   */
  public stopMonitoring(): void {
    if (!this.isMonitoring) {
      return;
    }

    this.isMonitoring = false;

    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
    }

    logger.info("Metrics monitoring stopped");
  }

  /**
   * Record a health metric
   */
  public recordMetric(
    metric: string,
    value: number,
    status: "healthy" | "warning" | "critical",
    details?: any
  ): void {
    const healthMetric: HealthMetric = {
      timestamp: new Date(),
      metric,
      value,
      status,
      details,
    };

    this.healthMetrics.push(healthMetric);
    this.cleanupOldMetrics();

    // Check if this metric triggers an alert
    this.checkAlertThresholds(healthMetric);

    // Emit metric event
    this.emit("metric", healthMetric);

    logger.debug("Health metric recorded", {
      metric,
      value,
      status,
    });
  }

  /**
   * Get current system health status
   */
  public getSystemHealth(): SystemHealth {
    const now = new Date();
    const recentMetrics = this.getRecentMetrics(5 * 60 * 1000); // Last 5 minutes
    const activeAlerts = Array.from(this.alerts.values()).filter(
      (alert) => !alert.resolved
    );

    // Determine overall health status
    const criticalAlerts = activeAlerts.filter(
      (alert) => alert.severity === "critical"
    );
    const warningAlerts = activeAlerts.filter(
      (alert) => alert.severity === "warning"
    );

    let overall: "healthy" | "degraded" | "critical";
    if (criticalAlerts.length > 0) {
      overall = "critical";
    } else if (warningAlerts.length > 0) {
      overall = "degraded";
    } else {
      overall = "healthy";
    }

    // Determine component health
    const submissionService = this.getComponentHealth(
      "submission",
      recentMetrics
    );
    const keyManagement = this.getComponentHealth(
      "key_management",
      recentMetrics
    );
    const networkConnectivity = this.getComponentHealth(
      "network",
      recentMetrics
    );

    return {
      overall,
      submissionService,
      keyManagement,
      networkConnectivity,
      lastUpdate: now,
      metrics: recentMetrics,
      activeAlerts,
    };
  }

  /**
   * Get recent metrics within time window
   */
  public getRecentMetrics(timeWindowMs: number): HealthMetric[] {
    const cutoff = new Date(Date.now() - timeWindowMs);
    return this.healthMetrics.filter((metric) => metric.timestamp >= cutoff);
  }

  /**
   * Get alerts by severity
   */
  public getAlerts(
    severity?: "warning" | "critical",
    includeResolved: boolean = false
  ): Alert[] {
    const alerts = Array.from(this.alerts.values());

    let filtered = alerts;

    if (!includeResolved) {
      filtered = filtered.filter((alert) => !alert.resolved);
    }

    if (severity) {
      filtered = filtered.filter((alert) => alert.severity === severity);
    }

    return filtered.sort(
      (a, b) => b.timestamp.getTime() - a.timestamp.getTime()
    );
  }

  /**
   * Resolve an alert
   */
  public resolveAlert(alertId: string): boolean {
    const alert = this.alerts.get(alertId);
    if (!alert || alert.resolved) {
      return false;
    }

    alert.resolved = true;
    alert.resolvedAt = new Date();

    logger.info("Alert resolved", {
      alertId,
      message: alert.message,
      resolvedAt: alert.resolvedAt,
    });

    this.emit("alertResolved", alert);
    return true;
  }

  /**
   * Monitor submission service health
   */
  public monitorSubmissionService(
    stats: SubmissionStats,
    queueSize: number
  ): void {
    const now = new Date();

    // Calculate failure rate
    const totalAttempts = stats.successfulSubmissions + stats.failedSubmissions;
    const failureRate =
      totalAttempts > 0 ? (stats.failedSubmissions / totalAttempts) * 100 : 0;

    // Record metrics
    this.recordMetric(
      "submission_failure_rate",
      failureRate,
      failureRate > this.config.alertThresholds.failureRate
        ? "critical"
        : "healthy",
      { stats }
    );

    this.recordMetric(
      "submission_consecutive_failures",
      stats.consecutiveFailures,
      stats.consecutiveFailures >=
        this.config.alertThresholds.consecutiveFailures
        ? "critical"
        : "healthy",
      { stats }
    );

    this.recordMetric(
      "submission_queue_size",
      queueSize,
      queueSize > this.config.alertThresholds.queueBacklog
        ? "warning"
        : "healthy",
      { queueSize }
    );

    this.recordMetric(
      "submission_average_gas",
      stats.averageGasUsed,
      "healthy",
      { stats }
    );

    // Check last submission time
    if (stats.lastSubmissionTime) {
      const timeSinceLastSubmission =
        now.getTime() - stats.lastSubmissionTime.getTime();
      const minutesSinceLastSubmission = timeSinceLastSubmission / (1000 * 60);

      this.recordMetric(
        "submission_last_success",
        minutesSinceLastSubmission,
        minutesSinceLastSubmission > 30 ? "warning" : "healthy",
        { lastSubmissionTime: stats.lastSubmissionTime }
      );
    }
  }

  /**
   * Monitor key management health
   */
  public monitorKeyManagement(
    isHealthy: boolean,
    rotationDue: boolean,
    lastValidation?: Date
  ): void {
    this.recordMetric(
      "key_management_health",
      isHealthy ? 1 : 0,
      isHealthy ? "healthy" : "critical",
      { isHealthy, rotationDue, lastValidation }
    );

    if (rotationDue) {
      this.recordMetric("key_rotation_due", 1, "warning", {
        rotationDue: true,
      });
    }

    if (lastValidation) {
      const timeSinceValidation = Date.now() - lastValidation.getTime();
      const hoursSinceValidation = timeSinceValidation / (1000 * 60 * 60);

      this.recordMetric(
        "key_last_validation",
        hoursSinceValidation,
        hoursSinceValidation > 24 ? "warning" : "healthy",
        { lastValidation }
      );
    }
  }

  /**
   * Monitor network connectivity
   */
  public monitorNetworkConnectivity(
    responseTime: number,
    isConnected: boolean,
    error?: string
  ): void {
    this.recordMetric(
      "network_response_time",
      responseTime,
      responseTime > this.config.alertThresholds.responseTime
        ? "warning"
        : "healthy",
      { responseTime, isConnected, error }
    );

    this.recordMetric(
      "network_connectivity",
      isConnected ? 1 : 0,
      isConnected ? "healthy" : "critical",
      { isConnected, error }
    );
  }

  /**
   * Perform comprehensive health check
   */
  private async performHealthCheck(): Promise<void> {
    try {
      logger.debug("Performing health check");

      // Emit health check event for other services to report their status
      this.emit("healthCheck");

      // Clean up old metrics and alerts
      this.cleanupOldMetrics();
      this.cleanupResolvedAlerts();

      // Log current system health
      const health = this.getSystemHealth();
      logger.debug("Health check completed", {
        overall: health.overall,
        activeAlerts: health.activeAlerts.length,
        metricsCount: health.metrics.length,
      });
    } catch (error) {
      logger.error("Health check failed:", error);
      this.recordMetric("health_check_error", 1, "critical", {
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  /**
   * Check if metrics trigger alert thresholds
   */
  private checkAlertThresholds(metric: HealthMetric): void {
    if (metric.status === "healthy") {
      // Check if we should resolve any existing alerts for this metric
      this.checkAlertResolution(metric);
      return;
    }

    const alertId = `${metric.metric}_${metric.status}`;

    // Don't create duplicate alerts
    if (this.alerts.has(alertId) && !this.alerts.get(alertId)!.resolved) {
      return;
    }

    let threshold = 0;
    let message = "";

    switch (metric.metric) {
      case "submission_failure_rate":
        threshold = this.config.alertThresholds.failureRate;
        message = `Submission failure rate (${metric.value.toFixed(
          2
        )}%) exceeds threshold (${threshold}%)`;
        break;
      case "submission_consecutive_failures":
        threshold = this.config.alertThresholds.consecutiveFailures;
        message = `Consecutive submission failures (${metric.value}) exceeds threshold (${threshold})`;
        break;
      case "submission_queue_size":
        threshold = this.config.alertThresholds.queueBacklog;
        message = `Submission queue backlog (${metric.value}) exceeds threshold (${threshold})`;
        break;
      case "network_response_time":
        threshold = this.config.alertThresholds.responseTime;
        message = `Network response time (${metric.value}ms) exceeds threshold (${threshold}ms)`;
        break;
      default:
        message = `${metric.metric} is in ${metric.status} state`;
    }

    const alert: Alert = {
      id: alertId,
      timestamp: metric.timestamp,
      severity: metric.status === "critical" ? "critical" : "warning",
      message,
      metric: metric.metric,
      value: metric.value,
      threshold,
      resolved: false,
    };

    this.alerts.set(alertId, alert);

    logger.warn("Alert triggered", alert);
    this.emit("alert", alert);
  }

  /**
   * Check if alerts should be resolved based on healthy metrics
   */
  private checkAlertResolution(metric: HealthMetric): void {
    const alertId = `${metric.metric}_warning`;
    const criticalAlertId = `${metric.metric}_critical`;

    [alertId, criticalAlertId].forEach((id) => {
      const alert = this.alerts.get(id);
      if (alert && !alert.resolved) {
        this.resolveAlert(id);
      }
    });
  }

  /**
   * Get component health status
   */
  private getComponentHealth(
    component: string,
    metrics: HealthMetric[]
  ): "healthy" | "degraded" | "critical" {
    const componentMetrics = metrics.filter((m) =>
      m.metric.startsWith(component)
    );

    if (componentMetrics.length === 0) {
      return "healthy";
    }

    const hasCritical = componentMetrics.some((m) => m.status === "critical");
    const hasWarning = componentMetrics.some((m) => m.status === "warning");

    if (hasCritical) return "critical";
    if (hasWarning) return "degraded";
    return "healthy";
  }

  /**
   * Clean up old metrics beyond retention period
   */
  private cleanupOldMetrics(): void {
    const cutoff = new Date(Date.now() - this.config.retentionPeriod);
    const initialCount = this.healthMetrics.length;

    this.healthMetrics = this.healthMetrics.filter(
      (metric) => metric.timestamp >= cutoff
    );

    const removedCount = initialCount - this.healthMetrics.length;
    if (removedCount > 0) {
      logger.debug(`Cleaned up ${removedCount} old health metrics`);
    }
  }

  /**
   * Clean up resolved alerts older than retention period
   */
  private cleanupResolvedAlerts(): void {
    const cutoff = new Date(Date.now() - this.config.retentionPeriod);
    const initialCount = this.alerts.size;

    for (const [id, alert] of this.alerts.entries()) {
      if (alert.resolved && alert.resolvedAt && alert.resolvedAt < cutoff) {
        this.alerts.delete(id);
      }
    }

    const removedCount = initialCount - this.alerts.size;
    if (removedCount > 0) {
      logger.debug(`Cleaned up ${removedCount} old resolved alerts`);
    }
  }
}
