import {
  Keypair,
  SorobanRpc,
  TransactionBuilder,
  Asset,
  Account,
  Networks,
  xdr,
  Contract,
  Address,
  nativeToScVal,
  scValToNative,
} from "stellar-sdk";
import { logger } from "../utils/logger";
import crypto from "crypto";

export interface PoolMetrics {
  poolId: string;
  liquidityDepth: string;
  volume24h: string;
  volatilityScore: number;
  avgSlippage: number;
  timestamp: number;
}

export interface SignedMetrics {
  metrics: PoolMetrics;
  signature: string;
  publicKey: string;
}

export interface MetricsSubmissionConfig {
  sorobanRpcUrl: string;
  networkPassphrase: string;
  contractId: string;
  signingKeypair: Keypair;
  batchSize: number;
  retryAttempts: number;
  retryDelay: number;
  timeoutMs: number;
}

export interface SubmissionResult {
  success: boolean;
  transactionHash?: string;
  error?: string;
  metricsCount: number;
  gasUsed?: number;
}

export interface SubmissionStats {
  totalSubmissions: number;
  successfulSubmissions: number;
  failedSubmissions: number;
  averageGasUsed: number;
  lastSubmissionTime: Date | null;
  consecutiveFailures: number;
}

/**
 * Service for submitting pool health metrics to Soroban contracts with cryptographic signing
 */
export class MetricsSubmissionService {
  private server: SorobanRpc.Server;
  private config: MetricsSubmissionConfig;
  private stats: SubmissionStats;
  private isSubmitting: boolean = false;
  private submissionQueue: PoolMetrics[] = [];

  constructor(config: MetricsSubmissionConfig) {
    this.config = config;
    this.server = new SorobanRpc.Server(config.sorobanRpcUrl);
    this.stats = {
      totalSubmissions: 0,
      successfulSubmissions: 0,
      failedSubmissions: 0,
      averageGasUsed: 0,
      lastSubmissionTime: null,
      consecutiveFailures: 0,
    };

    logger.info("MetricsSubmissionService initialized", {
      contractId: config.contractId,
      batchSize: config.batchSize,
      retryAttempts: config.retryAttempts,
    });
  }

  /**
   * Sign pool metrics using the configured signing keypair
   */
  private signMetrics(metrics: PoolMetrics): SignedMetrics {
    try {
      // Create a deterministic string representation of the metrics
      const metricsString = JSON.stringify({
        poolId: metrics.poolId,
        liquidityDepth: metrics.liquidityDepth,
        volume24h: metrics.volume24h,
        volatilityScore: metrics.volatilityScore,
        avgSlippage: metrics.avgSlippage,
        timestamp: metrics.timestamp,
      });

      // Create hash of the metrics
      const hash = crypto.createHash("sha256").update(metricsString).digest();

      // Sign the hash using the keypair
      const signature = this.config.signingKeypair.sign(hash);

      return {
        metrics,
        signature: signature.toString("base64"),
        publicKey: this.config.signingKeypair.publicKey(),
      };
    } catch (error) {
      logger.error("Error signing metrics:", error);
      throw new Error(`Failed to sign metrics: ${error}`);
    }
  }

  /**
   * Verify the signature of signed metrics
   */
  private verifySignature(signedMetrics: SignedMetrics): boolean {
    try {
      const metricsString = JSON.stringify({
        poolId: signedMetrics.metrics.poolId,
        liquidityDepth: signedMetrics.metrics.liquidityDepth,
        volume24h: signedMetrics.metrics.volume24h,
        volatilityScore: signedMetrics.metrics.volatilityScore,
        avgSlippage: signedMetrics.metrics.avgSlippage,
        timestamp: signedMetrics.metrics.timestamp,
      });

      const hash = crypto.createHash("sha256").update(metricsString).digest();
      const signature = Buffer.from(signedMetrics.signature, "base64");

      const keypair = Keypair.fromPublicKey(signedMetrics.publicKey);
      return keypair.verify(hash, signature);
    } catch (error) {
      logger.error("Error verifying signature:", error);
      return false;
    }
  }

  /**
   * Add metrics to the submission queue
   */
  public queueMetrics(metrics: PoolMetrics[]): void {
    // Validate metrics freshness (should be within last 5 minutes)
    const now = Date.now();
    const validMetrics = metrics.filter((metric) => {
      const age = now - metric.timestamp;
      const maxAge = 5 * 60 * 1000; // 5 minutes

      if (age > maxAge) {
        logger.warn(`Rejecting stale metrics for pool ${metric.poolId}`, {
          age: age / 1000,
          maxAge: maxAge / 1000,
        });
        return false;
      }
      return true;
    });

    this.submissionQueue.push(...validMetrics);
    logger.info(`Queued ${validMetrics.length} metrics for submission`, {
      queueSize: this.submissionQueue.length,
      rejected: metrics.length - validMetrics.length,
    });
  }

  /**
   * Process the submission queue in batches
   */
  public async processQueue(): Promise<void> {
    if (this.isSubmitting || this.submissionQueue.length === 0) {
      return;
    }

    this.isSubmitting = true;

    try {
      while (this.submissionQueue.length > 0) {
        const batch = this.submissionQueue.splice(0, this.config.batchSize);
        await this.submitMetricsBatch(batch);

        // Small delay between batches to avoid overwhelming the network
        if (this.submissionQueue.length > 0) {
          await this.delay(1000);
        }
      }
    } catch (error) {
      logger.error("Error processing submission queue:", error);
    } finally {
      this.isSubmitting = false;
    }
  }

  /**
   * Submit a batch of metrics to the Soroban contract
   */
  private async submitMetricsBatch(
    metrics: PoolMetrics[]
  ): Promise<SubmissionResult> {
    let lastError: Error | null = null;

    for (let attempt = 1; attempt <= this.config.retryAttempts; attempt++) {
      try {
        logger.info(
          `Submitting metrics batch (attempt ${attempt}/${this.config.retryAttempts})`,
          {
            metricsCount: metrics.length,
            poolIds: metrics.map((m) => m.poolId),
          }
        );

        const result = await this.submitToContract(metrics);

        // Update stats on success
        this.stats.totalSubmissions++;
        this.stats.successfulSubmissions++;
        this.stats.lastSubmissionTime = new Date();
        this.stats.consecutiveFailures = 0;

        if (result.gasUsed) {
          this.stats.averageGasUsed =
            (this.stats.averageGasUsed *
              (this.stats.successfulSubmissions - 1) +
              result.gasUsed) /
            this.stats.successfulSubmissions;
        }

        logger.info("Metrics batch submitted successfully", {
          transactionHash: result.transactionHash,
          gasUsed: result.gasUsed,
          metricsCount: result.metricsCount,
        });

        return result;
      } catch (error) {
        lastError = error as Error;
        logger.warn(`Metrics submission attempt ${attempt} failed:`, error);

        if (attempt < this.config.retryAttempts) {
          const delay = this.config.retryDelay * Math.pow(2, attempt - 1); // Exponential backoff
          logger.info(`Retrying in ${delay}ms...`);
          await this.delay(delay);
        }
      }
    }

    // All attempts failed
    this.stats.totalSubmissions++;
    this.stats.failedSubmissions++;
    this.stats.consecutiveFailures++;

    const errorMessage = `Failed to submit metrics after ${this.config.retryAttempts} attempts: ${lastError?.message}`;
    logger.error(errorMessage, {
      metricsCount: metrics.length,
      consecutiveFailures: this.stats.consecutiveFailures,
    });

    // Alert if consecutive failures exceed threshold
    if (this.stats.consecutiveFailures >= 3) {
      this.alertOnFailure(errorMessage);
    }

    return {
      success: false,
      error: errorMessage,
      metricsCount: metrics.length,
    };
  }

  /**
   * Submit metrics to the Soroban contract
   */
  private async submitToContract(
    metrics: PoolMetrics[]
  ): Promise<SubmissionResult> {
    try {
      // Sign all metrics
      const signedMetrics = metrics.map((metric) => this.signMetrics(metric));

      // Verify signatures before submission
      for (const signed of signedMetrics) {
        if (!this.verifySignature(signed)) {
          throw new Error(
            `Invalid signature for pool ${signed.metrics.poolId}`
          );
        }
      }

      // Get account info for transaction building
      const sourceAccount = await this.server.getAccount(
        this.config.signingKeypair.publicKey()
      );

      // Build transaction with batch metric submission
      const transaction = new TransactionBuilder(sourceAccount, {
        fee: "100000", // Higher fee for contract calls
        networkPassphrase: this.config.networkPassphrase,
      });

      // Add operations for each metric
      for (const signed of signedMetrics) {
        // Create contract call operation
        const contract = new Contract(this.config.contractId);

        const operation = contract.call(
          "update_pool_metrics",
          nativeToScVal(signed.metrics.poolId, { type: "string" }),
          this.encodeMetricsForContract(signed.metrics),
          nativeToScVal(Buffer.from(signed.signature, "base64"), {
            type: "bytes",
          })
        );

        transaction.addOperation(operation);
      }

      // Set timeout and build
      transaction.setTimeout(this.config.timeoutMs / 1000);
      const builtTransaction = transaction.build();

      // Sign transaction
      builtTransaction.sign(this.config.signingKeypair);

      // Simulate transaction first
      const simulationResponse = await this.server.simulateTransaction(
        builtTransaction
      );

      if (SorobanRpc.Api.isSimulationError(simulationResponse)) {
        throw new Error(
          `Transaction simulation failed: ${simulationResponse.error}`
        );
      }

      // Prepare transaction with simulation results
      const preparedTransaction = SorobanRpc.assembleTransaction(
        builtTransaction,
        simulationResponse
      ).build();

      // Sign the prepared transaction
      preparedTransaction.sign(this.config.signingKeypair);

      // Submit transaction
      const submitResponse = await this.server.sendTransaction(
        preparedTransaction
      );

      if (submitResponse.status === "ERROR") {
        throw new Error(
          `Transaction submission failed: ${submitResponse.errorResult}`
        );
      }

      // Wait for transaction confirmation
      const confirmedTransaction = await this.waitForConfirmation(
        submitResponse.hash
      );

      return {
        success: true,
        transactionHash: submitResponse.hash,
        metricsCount: metrics.length,
        gasUsed: this.extractGasUsed(confirmedTransaction),
      };
    } catch (error) {
      logger.error("Contract submission error:", error);
      throw error;
    }
  }

  /**
   * Encode metrics for contract submission
   */
  private encodeMetricsForContract(metrics: PoolMetrics): xdr.ScVal {
    // Create metrics struct using nativeToScVal
    const metricsMap = new Map([
      ["liquidity_depth", BigInt(metrics.liquidityDepth)],
      ["volume_24h", BigInt(metrics.volume24h)],
      ["volatility_score", BigInt(metrics.volatilityScore)],
      ["avg_slippage", BigInt(metrics.avgSlippage)],
      ["timestamp", BigInt(metrics.timestamp)],
    ]);

    return nativeToScVal(metricsMap, { type: "map" });
  }

  /**
   * Wait for transaction confirmation
   */
  private async waitForConfirmation(
    hash: string,
    maxWaitTime: number = 30000
  ): Promise<any> {
    const startTime = Date.now();

    while (Date.now() - startTime < maxWaitTime) {
      try {
        const response = await this.server.getTransaction(hash);

        if (response.status === "SUCCESS") {
          return response;
        } else if (response.status === "FAILED") {
          throw new Error(`Transaction failed: ${response.resultXdr}`);
        }

        // Wait before next check
        await this.delay(1000);
      } catch (error) {
        // Transaction might not be available yet
        await this.delay(1000);
      }
    }

    throw new Error(`Transaction confirmation timeout after ${maxWaitTime}ms`);
  }

  /**
   * Extract gas used from transaction response
   */
  private extractGasUsed(transaction: any): number {
    try {
      // Extract gas usage from transaction meta
      if (transaction.resultMetaXdr) {
        // Parse the meta XDR to get gas usage
        // This is a simplified implementation
        return 100000; // Placeholder - actual implementation would parse XDR
      }
      return 0;
    } catch (error) {
      logger.warn("Could not extract gas usage:", error);
      return 0;
    }
  }

  /**
   * Alert on submission failures
   */
  private alertOnFailure(errorMessage: string): void {
    logger.error("ALERT: Multiple consecutive metric submission failures", {
      consecutiveFailures: this.stats.consecutiveFailures,
      error: errorMessage,
      stats: this.stats,
    });

    // In a production system, this would integrate with alerting systems
    // like PagerDuty, Slack, email notifications, etc.
  }

  /**
   * Get submission statistics
   */
  public getStats(): SubmissionStats {
    return { ...this.stats };
  }

  /**
   * Get current queue size
   */
  public getQueueSize(): number {
    return this.submissionQueue.length;
  }

  /**
   * Check if service is healthy
   */
  public isHealthy(): boolean {
    return this.stats.consecutiveFailures < 5;
  }

  /**
   * Clear the submission queue
   */
  public clearQueue(): void {
    this.submissionQueue = [];
    logger.info("Submission queue cleared");
  }

  /**
   * Utility method for delays
   */
  private delay(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}
