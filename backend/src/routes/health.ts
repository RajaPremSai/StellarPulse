/**
 * Health and Error Monitoring API Routes
 * Provides endpoints for system health monitoring and error reporting
 */

import { Router, Request, Response } from "express";
import { HealthMonitorService } from "../services/health-monitor";
import { ErrorHandlerMiddleware } from "../middleware/error-handler";
import { asyncHandler } from "../middleware/error-handler";
import { logger } from "../utils/logger";

export function createHealthRoutes(
  healthMonitor: HealthMonitorService,
  errorHandler: ErrorHandlerMiddleware
): Router {
  const router = Router();

  /**
   * GET /health - Get current system health status
   */
  router.get(
    "/health",
    asyncHandler(async (req: Request, res: Response) => {
      const healthReport = healthMonitor.getCurrentHealthReport();

      if (!healthReport) {
        // Force a health check if no report exists
        const report = await healthMonitor.forceHealthCheck();
        res.json({
          status: "success",
          data: report,
        });
        return;
      }

      // Set appropriate HTTP status based on health
      let statusCode = 200;
      if (healthReport.overall === "degraded") {
        statusCode = 206; // Partial Content
      } else if (healthReport.overall === "unhealthy") {
        statusCode = 503; // Service Unavailable
      }

      res.status(statusCode).json({
        status: healthReport.overall === "healthy" ? "success" : "degraded",
        data: healthReport,
      });
    })
  );

  /**
   * GET /health/services - Get detailed service health information
   */
  router.get(
    "/health/services",
    asyncHandler(async (req: Request, res: Response) => {
      const healthReport = healthMonitor.getCurrentHealthReport();

      if (!healthReport) {
        res.status(503).json({
          status: "error",
          message: "Health monitoring not available",
        });
        return;
      }

      res.json({
        status: "success",
        data: {
          services: healthReport.services,
          timestamp: healthReport.timestamp,
        },
      });
    })
  );

  /**
   * GET /health/circuit-breakers - Get circuit breaker status
   */
  router.get(
    "/health/circuit-breakers",
    asyncHandler(async (req: Request, res: Response) => {
      const healthReport = healthMonitor.getCurrentHealthReport();

      if (!healthReport) {
        res.status(503).json({
          status: "error",
          message: "Health monitoring not available",
        });
        return;
      }

      res.json({
        status: "success",
        data: {
          circuitBreakers: healthReport.circuitBreakers,
          timestamp: healthReport.timestamp,
        },
      });
    })
  );

  /**
   * GET /health/degradation - Get graceful degradation status
   */
  router.get(
    "/health/degradation",
    asyncHandler(async (req: Request, res: Response) => {
      const degradationManager = healthMonitor.getDegradationManager();
      const systemHealth = degradationManager.getSystemHealth();
      const cacheStats = degradationManager.getCacheStats();

      res.json({
        status: "success",
        data: {
          systemHealth,
          cacheStats,
          timestamp: new Date(),
        },
      });
    })
  );

  /**
   * GET /health/alerts - Get recent alerts
   */
  router.get(
    "/health/alerts",
    asyncHandler(async (req: Request, res: Response) => {
      const limit = parseInt(req.query.limit as string) || 50;
      const alerts = healthMonitor.getAlertHistory(limit);

      res.json({
        status: "success",
        data: {
          alerts,
          count: alerts.length,
        },
      });
    })
  );

  /**
   * GET /health/errors - Get error statistics
   */
  router.get(
    "/health/errors",
    asyncHandler(async (req: Request, res: Response) => {
      const errorStats = errorHandler.getErrorStats();

      res.json({
        status: "success",
        data: errorStats,
      });
    })
  );

  /**
   * POST /health/check - Force a health check
   */
  router.post(
    "/health/check",
    asyncHandler(async (req: Request, res: Response) => {
      logger.info("Manual health check requested");

      const healthReport = await healthMonitor.forceHealthCheck();

      res.json({
        status: "success",
        message: "Health check completed",
        data: healthReport,
      });
    })
  );

  /**
   * POST /health/simulate-failure - Simulate service failure (for testing)
   */
  router.post(
    "/health/simulate-failure",
    asyncHandler(async (req: Request, res: Response) => {
      const { serviceName, duration } = req.body;

      if (!serviceName) {
        res.status(400).json({
          status: "error",
          message: "serviceName is required",
        });
        return;
      }

      const failureDuration = duration || 30000; // Default 30 seconds

      healthMonitor.simulateServiceFailure(serviceName, failureDuration);

      logger.warn(`Simulated failure for service: ${serviceName}`, {
        duration: failureDuration,
        requestedBy: req.ip,
      });

      res.json({
        status: "success",
        message: `Simulated failure for service ${serviceName}`,
        data: {
          serviceName,
          duration: failureDuration,
        },
      });
    })
  );

  /**
   * POST /health/clear-cache - Clear degradation cache
   */
  router.post(
    "/health/clear-cache",
    asyncHandler(async (req: Request, res: Response) => {
      const degradationManager = healthMonitor.getDegradationManager();

      degradationManager.clearCache();
      degradationManager.clearStaleData();

      logger.info("Degradation cache cleared", { requestedBy: req.ip });

      res.json({
        status: "success",
        message: "Cache cleared successfully",
      });
    })
  );

  /**
   * POST /health/reset-errors - Reset error statistics
   */
  router.post(
    "/health/reset-errors",
    asyncHandler(async (req: Request, res: Response) => {
      errorHandler.clearStats();

      logger.info("Error statistics reset", { requestedBy: req.ip });

      res.json({
        status: "success",
        message: "Error statistics reset successfully",
      });
    })
  );

  /**
   * GET /health/recommendations - Get system recommendations
   */
  router.get(
    "/health/recommendations",
    asyncHandler(async (req: Request, res: Response) => {
      const healthReport = healthMonitor.getCurrentHealthReport();

      if (!healthReport) {
        res.status(503).json({
          status: "error",
          message: "Health monitoring not available",
        });
        return;
      }

      // Generate additional recommendations based on current state
      const additionalRecommendations =
        generateAdditionalRecommendations(healthReport);

      res.json({
        status: "success",
        data: {
          recommendations: [
            ...healthReport.recommendations,
            ...additionalRecommendations,
          ],
          timestamp: healthReport.timestamp,
        },
      });
    })
  );

  /**
   * GET /health/recovery-actions - Get available recovery actions
   */
  router.get(
    "/health/recovery-actions",
    asyncHandler(async (req: Request, res: Response) => {
      const healthReport = healthMonitor.getCurrentHealthReport();

      if (!healthReport) {
        res.status(503).json({
          status: "error",
          message: "Health monitoring not available",
        });
        return;
      }

      const recoveryActions = generateRecoveryActions(healthReport);

      res.json({
        status: "success",
        data: {
          recoveryActions,
          timestamp: new Date(),
        },
      });
    })
  );

  return router;
}

/**
 * Generate additional recommendations based on system state
 */
function generateAdditionalRecommendations(healthReport: any): string[] {
  const recommendations: string[] = [];

  // Check for patterns in service failures
  const unhealthyServices = healthReport.services.filter(
    (s: any) => s.status === "unhealthy"
  );
  if (unhealthyServices.length > 1) {
    recommendations.push(
      "Multiple services are failing - check network connectivity and infrastructure"
    );
  }

  // Check circuit breaker patterns
  const openCircuitBreakers = healthReport.circuitBreakers.filter(
    (cb: any) => cb.state === "OPEN"
  );
  if (openCircuitBreakers.length > 0) {
    recommendations.push(
      `${openCircuitBreakers.length} circuit breaker(s) are open - services are being protected from cascading failures`
    );
  }

  // Check degradation status
  if (healthReport.degradationActive) {
    recommendations.push(
      "System is running in degraded mode - some features may be limited"
    );
    recommendations.push(
      "Monitor service recovery and consider manual intervention if degradation persists"
    );
  }

  return recommendations;
}

/**
 * Generate recovery actions based on system state
 */
function generateRecoveryActions(healthReport: any): Array<{
  action: string;
  description: string;
  automated: boolean;
  priority: "high" | "medium" | "low";
  estimatedTime?: string;
}> {
  const actions: Array<{
    action: string;
    description: string;
    automated: boolean;
    priority: "high" | "medium" | "low";
    estimatedTime?: string;
  }> = [];

  // Actions for unhealthy services
  const unhealthyServices = healthReport.services.filter(
    (s: any) => s.status === "unhealthy"
  );
  for (const service of unhealthyServices) {
    actions.push({
      action: `RESTART_${service.service.toUpperCase()}`,
      description: `Restart ${service.service} service`,
      automated: false,
      priority: "high",
      estimatedTime: "2-5 minutes",
    });
  }

  // Actions for open circuit breakers
  const openCircuitBreakers = healthReport.circuitBreakers.filter(
    (cb: any) => cb.state === "OPEN"
  );
  for (const cb of openCircuitBreakers) {
    actions.push({
      action: `MONITOR_${cb.name.toUpperCase()}`,
      description: `Monitor ${cb.name} service recovery`,
      automated: true,
      priority: "medium",
      estimatedTime: "30 seconds - 5 minutes",
    });
  }

  // Actions for degraded system
  if (healthReport.degradationActive) {
    actions.push({
      action: "CLEAR_CACHE",
      description: "Clear degradation cache to force fresh data",
      automated: false,
      priority: "low",
      estimatedTime: "10 seconds",
    });

    actions.push({
      action: "FORCE_HEALTH_CHECK",
      description: "Force comprehensive health check",
      automated: false,
      priority: "medium",
      estimatedTime: "30 seconds",
    });
  }

  return actions.sort((a, b) => {
    const priorityOrder = { high: 3, medium: 2, low: 1 };
    return priorityOrder[b.priority] - priorityOrder[a.priority];
  });
}
