/**
 * Retry Handler with Exponential Backoff
 * Provides configurable retry logic for failed operations
 */

export interface RetryConfig {
  maxAttempts: number;
  baseDelay: number; // Initial delay in ms
  maxDelay: number; // Maximum delay in ms
  backoffMultiplier: number; // Multiplier for exponential backoff
  jitter: boolean; // Add randomness to prevent thundering herd
  retryCondition?: (error: Error) => boolean; // Custom condition for retrying
}

export interface RetryStats {
  totalAttempts: number;
  successfulRetries: number;
  failedRetries: number;
  averageAttempts: number;
  lastRetryTime: number | null;
}

export class RetryableError extends Error {
  constructor(message: string, public readonly shouldRetry: boolean = true) {
    super(message);
    this.name = "RetryableError";
  }
}

export class RetryHandler {
  private stats: RetryStats = {
    totalAttempts: 0,
    successfulRetries: 0,
    failedRetries: 0,
    averageAttempts: 0,
    lastRetryTime: null,
  };

  constructor(
    private readonly name: string,
    private readonly config: RetryConfig
  ) {}

  /**
   * Execute a function with retry logic
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    let lastError: Error;
    let totalAttempts = 0;

    for (let attempt = 1; attempt <= this.config.maxAttempts; attempt++) {
      totalAttempts++;
      this.stats.totalAttempts++;

      try {
        const result = await fn();

        // Update stats on success
        if (attempt > 1) {
          this.stats.successfulRetries++;
          this.updateAverageAttempts(totalAttempts);
        }

        return result;
      } catch (error) {
        lastError = error as Error;

        // Check if we should retry this error
        if (!this.shouldRetry(error as Error)) {
          this.stats.failedRetries++;
          throw error;
        }

        // Don't delay on the last attempt
        if (attempt < this.config.maxAttempts) {
          const delay = this.calculateDelay(attempt);
          await this.delay(delay);
          this.stats.lastRetryTime = Date.now();
        }
      }
    }

    // All attempts failed
    this.stats.failedRetries++;
    this.updateAverageAttempts(totalAttempts);

    throw new Error(
      `Operation '${this.name}' failed after ${
        this.config.maxAttempts
      } attempts. Last error: ${lastError!.message}`
    );
  }

  /**
   * Determine if an error should trigger a retry
   */
  private shouldRetry(error: Error): boolean {
    // Use custom retry condition if provided
    if (this.config.retryCondition) {
      return this.config.retryCondition(error);
    }

    // Default retry conditions
    if (error instanceof RetryableError) {
      return error.shouldRetry;
    }

    // Retry on network errors, timeouts, and temporary failures
    const retryablePatterns = [
      /network/i,
      /timeout/i,
      /connection/i,
      /temporary/i,
      /rate limit/i,
      /service unavailable/i,
      /internal server error/i,
      /bad gateway/i,
      /gateway timeout/i,
    ];

    return retryablePatterns.some((pattern) => pattern.test(error.message));
  }

  /**
   * Calculate delay for exponential backoff with jitter
   */
  private calculateDelay(attempt: number): number {
    let delay =
      this.config.baseDelay *
      Math.pow(this.config.backoffMultiplier, attempt - 1);

    // Cap at maximum delay
    delay = Math.min(delay, this.config.maxDelay);

    // Add jitter to prevent thundering herd
    if (this.config.jitter) {
      const jitterAmount = delay * 0.1; // 10% jitter
      delay += (Math.random() - 0.5) * 2 * jitterAmount;
    }

    return Math.max(0, Math.floor(delay));
  }

  /**
   * Update average attempts statistic
   */
  private updateAverageAttempts(attempts: number): void {
    const totalOperations =
      this.stats.successfulRetries + this.stats.failedRetries;
    if (totalOperations > 0) {
      this.stats.averageAttempts =
        (this.stats.averageAttempts * (totalOperations - 1) + attempts) /
        totalOperations;
    }
  }

  /**
   * Utility method for delays
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Get retry statistics
   */
  getStats(): RetryStats {
    return { ...this.stats };
  }

  /**
   * Reset statistics
   */
  resetStats(): void {
    this.stats = {
      totalAttempts: 0,
      successfulRetries: 0,
      failedRetries: 0,
      averageAttempts: 0,
      lastRetryTime: null,
    };
  }
}

/**
 * Predefined retry configurations for common scenarios
 */
export const RetryConfigs = {
  // For network requests
  NETWORK: {
    maxAttempts: 3,
    baseDelay: 1000,
    maxDelay: 10000,
    backoffMultiplier: 2,
    jitter: true,
  } as RetryConfig,

  // For database operations
  DATABASE: {
    maxAttempts: 5,
    baseDelay: 500,
    maxDelay: 5000,
    backoffMultiplier: 1.5,
    jitter: true,
  } as RetryConfig,

  // For contract interactions
  CONTRACT: {
    maxAttempts: 4,
    baseDelay: 2000,
    maxDelay: 15000,
    backoffMultiplier: 2,
    jitter: true,
  } as RetryConfig,

  // For metrics submission
  METRICS: {
    maxAttempts: 6,
    baseDelay: 1000,
    maxDelay: 30000,
    backoffMultiplier: 2,
    jitter: true,
    retryCondition: (error: Error) => {
      // Don't retry on signature or validation errors
      return (
        !error.message.includes("signature") &&
        !error.message.includes("validation") &&
        !error.message.includes("unauthorized")
      );
    },
  } as RetryConfig,
};
