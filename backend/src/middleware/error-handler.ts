/**
 * Enhanced Error Handling Middleware
 * Provides comprehensive error handling with user-friendly responses and recovery suggestions
 */

import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";
import {
  SystemError,
  ErrorFactory,
  ErrorResponseFormatter,
} from "../utils/error-types";
import { CircuitBreakerError } from "../utils/circuit-breaker";
import { RetryableError } from "../utils/retry-handler";

export interface ErrorHandlerConfig {
  includeStackTrace: boolean;
  logErrors: boolean;
  enableRecoveryActions: boolean;
  enableMetrics: boolean;
}

export class ErrorHandlerMiddleware {
  private errorCounts: Map<string, number> = new Map();
  private lastErrors: Map<string, { error: SystemError; timestamp: number }> =
    new Map();

  constructor(private readonly config: ErrorHandlerConfig) {}

  /**
   * Main error handling middleware
   */
  handle = (
    error: Error,
    req: Request,
    res: Response,
    next: NextFunction
  ): void => {
    // Generate request ID if not present
    const requestId =
      (req.headers["x-request-id"] as string) || this.generateRequestId();

    // Convert to SystemError if needed
    const systemError =
      error instanceof SystemError
        ? error
        : ErrorFactory.createFromError(error, {
            requestId,
            endpoint: `${req.method} ${req.path}`,
            userId: (req as any).user?.id,
          });

    // Update error context with request information
    systemError.userFriendlyError.context = {
      ...systemError.userFriendlyError.context,
      requestId,
      endpoint: `${req.method} ${req.path}`,
      userId: (req as any).user?.id,
    };

    // Log the error
    if (this.config.logErrors) {
      this.logError(systemError, req);
    }

    // Update error metrics
    if (this.config.enableMetrics) {
      this.updateErrorMetrics(systemError);
    }

    // Handle specific error types
    if (error instanceof CircuitBreakerError) {
      this.handleCircuitBreakerError(error, res, requestId);
      return;
    }

    if (error instanceof RetryableError) {
      this.handleRetryableError(error, res, requestId);
      return;
    }

    // Send error response
    this.sendErrorResponse(systemError, res);
  };

  /**
   * Handle circuit breaker errors
   */
  private handleCircuitBreakerError(
    error: CircuitBreakerError,
    res: Response,
    requestId: string
  ): void {
    const systemError = new SystemError(
      "CIRCUIT_BREAKER_OPEN",
      "EXTERNAL_SERVICE" as any,
      "HIGH" as any,
      "Service Temporarily Unavailable",
      "The service is temporarily unavailable due to high error rates. Please try again later.",
      error.message,
      { requestId },
      [
        {
          action: "WAIT_AND_RETRY",
          description: "Wait and try again in a few minutes",
          automated: false,
        },
        {
          action: "USE_ALTERNATIVE",
          description: "Try using alternative features",
          automated: false,
        },
      ],
      true
    );

    res.status(503).json(ErrorResponseFormatter.formatForAPI(systemError));
  }

  /**
   * Handle retryable errors
   */
  private handleRetryableError(
    error: RetryableError,
    res: Response,
    requestId: string
  ): void {
    const systemError = new SystemError(
      "RETRYABLE_ERROR",
      "SYSTEM" as any,
      "MEDIUM" as any,
      "Temporary Issue",
      "A temporary issue occurred. The system will automatically retry the operation.",
      error.message,
      { requestId },
      [
        {
          action: "AUTO_RETRY",
          description: "Automatically retrying",
          automated: true,
          estimatedTime: "30 seconds",
        },
      ],
      true
    );

    res.status(502).json(ErrorResponseFormatter.formatForAPI(systemError));
  }

  /**
   * Send error response based on error type and severity
   */
  private sendErrorResponse(error: SystemError, res: Response): void {
    const statusCode = this.getHttpStatusCode(error);
    const response = ErrorResponseFormatter.formatForAPI(error);

    // Add stack trace in development if configured
    if (
      this.config.includeStackTrace &&
      process.env.NODE_ENV === "development"
    ) {
      response.stack = error.stack;
    }

    res.status(statusCode).json(response);
  }

  /**
   * Determine HTTP status code based on error
   */
  private getHttpStatusCode(error: SystemError): number {
    const { category, severity } = error.userFriendlyError;

    // Map error categories to HTTP status codes
    switch (category) {
      case "VALIDATION":
        return 400;
      case "AUTHENTICATION":
        return 401;
      case "RATE_LIMIT":
        return 429;
      case "NETWORK":
      case "EXTERNAL_SERVICE":
        return 502;
      case "DATABASE":
        return 503;
      case "CONTRACT":
        return severity === "CRITICAL" ? 503 : 400;
      case "CONFIGURATION":
        return 500;
      default:
        return severity === "CRITICAL" ? 500 : 400;
    }
  }

  /**
   * Log error with appropriate level based on severity
   */
  private logError(error: SystemError, req: Request): void {
    const logData = {
      ...ErrorResponseFormatter.formatForLogging(error),
      request: {
        method: req.method,
        url: req.url,
        headers: req.headers,
        body: req.body,
        params: req.params,
        query: req.query,
      },
    };

    switch (error.userFriendlyError.severity) {
      case "CRITICAL":
        logger.error("Critical error occurred", logData);
        break;
      case "HIGH":
        logger.error("High severity error", logData);
        break;
      case "MEDIUM":
        logger.warn("Medium severity error", logData);
        break;
      case "LOW":
        logger.info("Low severity error", logData);
        break;
    }
  }

  /**
   * Update error metrics for monitoring
   */
  private updateErrorMetrics(error: SystemError): void {
    const errorKey = `${error.userFriendlyError.category}:${error.userFriendlyError.code}`;
    const currentCount = this.errorCounts.get(errorKey) || 0;
    this.errorCounts.set(errorKey, currentCount + 1);

    // Store last error for analysis
    this.lastErrors.set(errorKey, {
      error,
      timestamp: Date.now(),
    });

    // Clean up old metrics (keep last 1000 entries)
    if (this.errorCounts.size > 1000) {
      const oldestKey = Array.from(this.errorCounts.keys())[0];
      this.errorCounts.delete(oldestKey);
      this.lastErrors.delete(oldestKey);
    }
  }

  /**
   * Generate unique request ID
   */
  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Get error statistics
   */
  getErrorStats(): {
    totalErrors: number;
    errorsByCategory: Record<string, number>;
    errorsByCode: Record<string, number>;
    recentErrors: Array<{ error: SystemError; timestamp: number }>;
  } {
    const totalErrors = Array.from(this.errorCounts.values()).reduce(
      (sum, count) => sum + count,
      0
    );

    const errorsByCategory: Record<string, number> = {};
    const errorsByCode: Record<string, number> = {};

    for (const [key, count] of this.errorCounts.entries()) {
      const [category, code] = key.split(":");
      errorsByCategory[category] = (errorsByCategory[category] || 0) + count;
      errorsByCode[code] = (errorsByCode[code] || 0) + count;
    }

    const recentErrors = Array.from(this.lastErrors.values())
      .sort((a, b) => b.timestamp - a.timestamp)
      .slice(0, 10);

    return {
      totalErrors,
      errorsByCategory,
      errorsByCode,
      recentErrors,
    };
  }

  /**
   * Clear error statistics
   */
  clearStats(): void {
    this.errorCounts.clear();
    this.lastErrors.clear();
  }
}

/**
 * Create error handler middleware with default configuration
 */
export function createErrorHandler(
  config: Partial<ErrorHandlerConfig> = {}
): ErrorHandlerMiddleware {
  const defaultConfig: ErrorHandlerConfig = {
    includeStackTrace: process.env.NODE_ENV === "development",
    logErrors: true,
    enableRecoveryActions: true,
    enableMetrics: true,
  };

  return new ErrorHandlerMiddleware({ ...defaultConfig, ...config });
}

/**
 * Async error wrapper for route handlers
 */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

/**
 * Validation error handler
 */
export function handleValidationError(
  error: any,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (error.isJoi || error.name === "ValidationError") {
    const validationError = ErrorFactory.createValidationError(
      error.details?.[0]?.path?.join(".") || "unknown",
      error.details?.[0]?.context?.value,
      error.details?.[0]?.message || error.message,
      {
        requestId: req.headers["x-request-id"] as string,
        endpoint: `${req.method} ${req.path}`,
      }
    );

    const response = ErrorResponseFormatter.formatForAPI(validationError);
    res.status(400).json(response);
    return;
  }

  next(error);
}
