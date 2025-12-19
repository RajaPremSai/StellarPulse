/**
 * Comprehensive Error Types and User-Friendly Error Messages
 * Provides structured error handling with recovery suggestions
 */

export enum ErrorCategory {
  NETWORK = "NETWORK",
  DATABASE = "DATABASE",
  CONTRACT = "CONTRACT",
  VALIDATION = "VALIDATION",
  AUTHENTICATION = "AUTHENTICATION",
  RATE_LIMIT = "RATE_LIMIT",
  CONFIGURATION = "CONFIGURATION",
  EXTERNAL_SERVICE = "EXTERNAL_SERVICE",
  SYSTEM = "SYSTEM",
}

export enum ErrorSeverity {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  CRITICAL = "CRITICAL",
}

export interface ErrorContext {
  userId?: string;
  poolId?: string;
  transactionHash?: string;
  endpoint?: string;
  timestamp: number;
  requestId?: string;
  additionalData?: Record<string, any>;
}

export interface RecoveryAction {
  action: string;
  description: string;
  automated: boolean;
  estimatedTime?: string;
}

export interface UserFriendlyError {
  code: string;
  category: ErrorCategory;
  severity: ErrorSeverity;
  title: string;
  message: string;
  technicalDetails: string;
  recoveryActions: RecoveryAction[];
  context: ErrorContext;
  retryable: boolean;
  contactSupport: boolean;
}

export class SystemError extends Error {
  public readonly userFriendlyError: UserFriendlyError;

  constructor(
    code: string,
    category: ErrorCategory,
    severity: ErrorSeverity,
    title: string,
    message: string,
    technicalDetails: string,
    context: Partial<ErrorContext> = {},
    recoveryActions: RecoveryAction[] = [],
    retryable: boolean = false
  ) {
    super(technicalDetails);
    this.name = "SystemError";

    this.userFriendlyError = {
      code,
      category,
      severity,
      title,
      message,
      technicalDetails,
      recoveryActions,
      context: {
        timestamp: Date.now(),
        ...context,
      },
      retryable,
      contactSupport: severity === ErrorSeverity.CRITICAL,
    };
  }

  static fromError(
    error: Error,
    context: Partial<ErrorContext> = {}
  ): SystemError {
    return ErrorFactory.createFromError(error, context);
  }
}

/**
 * Factory for creating user-friendly errors from various error types
 */
export class ErrorFactory {
  private static readonly errorMappings: Map<
    string,
    Partial<UserFriendlyError>
  > = new Map([
    // Network Errors
    [
      "ECONNREFUSED",
      {
        category: ErrorCategory.NETWORK,
        severity: ErrorSeverity.HIGH,
        title: "Connection Failed",
        message:
          "Unable to connect to the service. Please check your internet connection and try again.",
        recoveryActions: [
          {
            action: "CHECK_CONNECTION",
            description: "Verify your internet connection",
            automated: false,
          },
          {
            action: "RETRY_REQUEST",
            description: "Retry the operation",
            automated: true,
            estimatedTime: "30 seconds",
          },
        ],
        retryable: true,
      },
    ],

    [
      "ETIMEDOUT",
      {
        category: ErrorCategory.NETWORK,
        severity: ErrorSeverity.MEDIUM,
        title: "Request Timeout",
        message:
          "The request took too long to complete. This might be due to network congestion.",
        recoveryActions: [
          {
            action: "RETRY_REQUEST",
            description: "Retry with longer timeout",
            automated: true,
            estimatedTime: "1 minute",
          },
          {
            action: "CHECK_NETWORK",
            description: "Check network stability",
            automated: false,
          },
        ],
        retryable: true,
      },
    ],

    // Database Errors
    [
      "CONNECTION_LOST",
      {
        category: ErrorCategory.DATABASE,
        severity: ErrorSeverity.HIGH,
        title: "Database Connection Lost",
        message:
          "Lost connection to the database. Your data is safe, but some features may be temporarily unavailable.",
        recoveryActions: [
          {
            action: "RECONNECT_DB",
            description: "Reconnecting to database",
            automated: true,
            estimatedTime: "10 seconds",
          },
          {
            action: "USE_CACHE",
            description: "Using cached data where possible",
            automated: true,
          },
        ],
        retryable: true,
      },
    ],

    // Contract Errors
    [
      "INSUFFICIENT_BALANCE",
      {
        category: ErrorCategory.CONTRACT,
        severity: ErrorSeverity.MEDIUM,
        title: "Insufficient Balance",
        message: "You don't have enough balance to complete this transaction.",
        recoveryActions: [
          {
            action: "CHECK_BALANCE",
            description: "Check your wallet balance",
            automated: false,
          },
          {
            action: "ADD_FUNDS",
            description: "Add funds to your wallet",
            automated: false,
          },
        ],
        retryable: false,
      },
    ],

    [
      "CONTRACT_ERROR",
      {
        category: ErrorCategory.CONTRACT,
        severity: ErrorSeverity.HIGH,
        title: "Smart Contract Error",
        message:
          "The smart contract encountered an error. This might be due to network congestion or contract issues.",
        recoveryActions: [
          {
            action: "RETRY_TRANSACTION",
            description: "Retry the transaction",
            automated: true,
            estimatedTime: "2 minutes",
          },
          {
            action: "CHECK_NETWORK_STATUS",
            description: "Check Stellar network status",
            automated: false,
          },
        ],
        retryable: true,
      },
    ],

    // Rate Limiting
    [
      "RATE_LIMITED",
      {
        category: ErrorCategory.RATE_LIMIT,
        severity: ErrorSeverity.MEDIUM,
        title: "Rate Limit Exceeded",
        message:
          "You're making requests too quickly. Please wait a moment before trying again.",
        recoveryActions: [
          {
            action: "WAIT_AND_RETRY",
            description: "Wait and retry automatically",
            automated: true,
            estimatedTime: "1 minute",
          },
          {
            action: "REDUCE_FREQUENCY",
            description: "Reduce request frequency",
            automated: false,
          },
        ],
        retryable: true,
      },
    ],

    // External Service Errors
    [
      "HORIZON_ERROR",
      {
        category: ErrorCategory.EXTERNAL_SERVICE,
        severity: ErrorSeverity.HIGH,
        title: "Stellar Network Issue",
        message:
          "There's an issue with the Stellar network. Some features may be temporarily unavailable.",
        recoveryActions: [
          {
            action: "USE_FALLBACK",
            description: "Using backup data sources",
            automated: true,
          },
          {
            action: "RETRY_LATER",
            description: "Retry in a few minutes",
            automated: true,
            estimatedTime: "5 minutes",
          },
        ],
        retryable: true,
      },
    ],
  ]);

  static createFromError(
    error: Error,
    context: Partial<ErrorContext> = {}
  ): SystemError {
    const errorKey = this.identifyErrorType(error);
    const mapping = this.errorMappings.get(errorKey);

    if (mapping) {
      return new SystemError(
        errorKey,
        mapping.category || ErrorCategory.SYSTEM,
        mapping.severity || ErrorSeverity.MEDIUM,
        mapping.title || "System Error",
        mapping.message || "An unexpected error occurred.",
        error.message,
        context,
        mapping.recoveryActions || [],
        mapping.retryable || false
      );
    }

    // Default error for unknown types
    return new SystemError(
      "UNKNOWN_ERROR",
      ErrorCategory.SYSTEM,
      ErrorSeverity.MEDIUM,
      "Unexpected Error",
      "An unexpected error occurred. Our team has been notified and is working on a fix.",
      error.message,
      context,
      [
        {
          action: "RETRY_REQUEST",
          description: "Try the operation again",
          automated: false,
        },
        {
          action: "CONTACT_SUPPORT",
          description: "Contact support if the issue persists",
          automated: false,
        },
      ],
      true
    );
  }

  private static identifyErrorType(error: Error): string {
    const message = error.message.toLowerCase();

    // Network errors
    if (
      message.includes("econnrefused") ||
      error.message.includes("ECONNREFUSED")
    ) {
      return "ECONNREFUSED";
    }
    if (message.includes("timeout") || message.includes("etimedout")) {
      return "ETIMEDOUT";
    }

    // Database errors
    if (message.includes("connection") && message.includes("lost")) {
      return "CONNECTION_LOST";
    }

    // Contract errors
    if (message.includes("insufficient") && message.includes("balance")) {
      return "INSUFFICIENT_BALANCE";
    }
    if (message.includes("contract") || message.includes("soroban")) {
      return "CONTRACT_ERROR";
    }

    // Rate limiting
    if (
      message.includes("rate limit") ||
      message.includes("too many requests")
    ) {
      return "RATE_LIMITED";
    }

    // Horizon/Stellar errors
    if (message.includes("horizon") || message.includes("stellar")) {
      return "HORIZON_ERROR";
    }

    return "UNKNOWN_ERROR";
  }

  /**
   * Create a validation error
   */
  static createValidationError(
    field: string,
    value: any,
    constraint: string,
    context: Partial<ErrorContext> = {}
  ): SystemError {
    return new SystemError(
      "VALIDATION_ERROR",
      ErrorCategory.VALIDATION,
      ErrorSeverity.LOW,
      "Invalid Input",
      `The ${field} field is invalid. ${constraint}`,
      `Validation failed for field '${field}' with value '${value}': ${constraint}`,
      context,
      [
        {
          action: "CORRECT_INPUT",
          description: `Please correct the ${field} field`,
          automated: false,
        },
        {
          action: "CHECK_FORMAT",
          description: "Verify the input format matches requirements",
          automated: false,
        },
      ],
      false
    );
  }

  /**
   * Create a configuration error
   */
  static createConfigurationError(
    configKey: string,
    issue: string,
    context: Partial<ErrorContext> = {}
  ): SystemError {
    return new SystemError(
      "CONFIGURATION_ERROR",
      ErrorCategory.CONFIGURATION,
      ErrorSeverity.CRITICAL,
      "Configuration Issue",
      "There's a configuration problem that prevents the system from working properly.",
      `Configuration error for '${configKey}': ${issue}`,
      context,
      [
        {
          action: "CHECK_CONFIG",
          description: "Verify system configuration",
          automated: false,
        },
        {
          action: "RESTART_SERVICE",
          description: "Restart the service after fixing configuration",
          automated: false,
        },
      ],
      false
    );
  }
}

/**
 * Error response formatter for API endpoints
 */
export class ErrorResponseFormatter {
  static formatForAPI(error: SystemError): any {
    return {
      error: {
        code: error.userFriendlyError.code,
        category: error.userFriendlyError.category,
        severity: error.userFriendlyError.severity,
        title: error.userFriendlyError.title,
        message: error.userFriendlyError.message,
        retryable: error.userFriendlyError.retryable,
        recoveryActions: error.userFriendlyError.recoveryActions,
        context: {
          timestamp: error.userFriendlyError.context.timestamp,
          requestId: error.userFriendlyError.context.requestId,
        },
      },
      // Include technical details only in development
      ...(process.env.NODE_ENV === "development" && {
        technicalDetails: error.userFriendlyError.technicalDetails,
        stack: error.stack,
      }),
    };
  }

  static formatForLogging(error: SystemError): any {
    return {
      error: error.userFriendlyError,
      stack: error.stack,
      timestamp: new Date().toISOString(),
    };
  }
}
