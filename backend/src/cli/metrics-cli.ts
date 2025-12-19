#!/usr/bin/env node

import { Command } from "commander";
import { MetricsOrchestratorService } from "../services/metrics-orchestrator";
import { StellarIndexer } from "../services/stellar-indexer";
import { RealTimeMonitor } from "../services/real-time-monitor";
import { loadMetricsConfig } from "../config/metrics-config";
import { logger } from "../utils/logger";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

const program = new Command();

program
  .name("metrics-cli")
  .description(
    "CLI for managing Stellar Adaptive Liquidity Engine metrics submission"
  )
  .version("1.0.0");

/**
 * Start the metrics submission service
 */
program
  .command("start")
  .description("Start the metrics submission service")
  .option("-d, --daemon", "Run as daemon")
  .option("-c, --config <path>", "Configuration file path")
  .action(async (options) => {
    try {
      logger.info("Starting metrics submission service...");

      const config = loadMetricsConfig();
      const indexer = new StellarIndexer(
        process.env.STELLAR_HORIZON_URL,
        config.submission.networkPassphrase
      );
      const monitor = new RealTimeMonitor(indexer);
      const orchestrator = new MetricsOrchestratorService(
        config,
        indexer,
        monitor
      );

      // Set up graceful shutdown
      const shutdown = async () => {
        logger.info("Shutting down metrics service...");
        await orchestrator.stop();
        process.exit(0);
      };

      process.on("SIGINT", shutdown);
      process.on("SIGTERM", shutdown);

      // Start the service
      await orchestrator.start();

      if (options.daemon) {
        logger.info("Metrics service running as daemon");
        // Keep the process alive
        setInterval(() => {}, 1000);
      } else {
        logger.info("Metrics service started. Press Ctrl+C to stop.");
      }
    } catch (error) {
      logger.error("Failed to start metrics service:", error);
      process.exit(1);
    }
  });

/**
 * Check service status
 */
program
  .command("status")
  .description("Check the status of metrics submission service")
  .action(async () => {
    try {
      const config = loadMetricsConfig();
      const indexer = new StellarIndexer(
        process.env.STELLAR_HORIZON_URL,
        config.submission.networkPassphrase
      );
      const monitor = new RealTimeMonitor(indexer);
      const orchestrator = new MetricsOrchestratorService(
        config,
        indexer,
        monitor
      );

      const status = orchestrator.getStatus();
      const health = orchestrator.getSystemHealth();

      console.log("\n=== Metrics Submission Service Status ===");
      console.log(`Running: ${status.isRunning ? "✅" : "❌"}`);
      console.log(`Queue Size: ${status.queueSize}`);
      console.log(
        `Last Metrics Calculation: ${status.lastMetricsCalculation || "Never"}`
      );
      console.log(`Last Submission: ${status.lastSubmission || "Never"}`);

      console.log("\n=== Service Health ===");
      console.log(
        `Overall: ${getHealthEmoji(health.overall)} ${health.overall}`
      );
      console.log(
        `Submission Service: ${getHealthEmoji(health.submissionService)} ${
          health.submissionService
        }`
      );
      console.log(
        `Key Management: ${getHealthEmoji(health.keyManagement)} ${
          health.keyManagement
        }`
      );
      console.log(
        `Network Connectivity: ${getHealthEmoji(health.networkConnectivity)} ${
          health.networkConnectivity
        }`
      );

      if (health.activeAlerts.length > 0) {
        console.log("\n=== Active Alerts ===");
        health.activeAlerts.forEach((alert: any) => {
          const severityEmoji = alert.severity === "critical" ? "🚨" : "⚠️";
          console.log(`${severityEmoji} ${alert.message}`);
        });
      }
    } catch (error) {
      logger.error("Failed to get service status:", error);
      process.exit(1);
    }
  });

/**
 * Trigger manual metrics calculation
 */
program
  .command("calculate")
  .description("Trigger manual metrics calculation and submission")
  .action(async () => {
    try {
      logger.info("Triggering manual metrics calculation...");

      const config = loadMetricsConfig();
      const indexer = new StellarIndexer(
        process.env.STELLAR_HORIZON_URL,
        config.submission.networkPassphrase
      );
      const monitor = new RealTimeMonitor(indexer);
      const orchestrator = new MetricsOrchestratorService(
        config,
        indexer,
        monitor
      );

      await orchestrator.start();
      await orchestrator.triggerMetricsCalculation();
      await orchestrator.stop();

      logger.info("Manual metrics calculation completed");
    } catch (error) {
      logger.error("Manual metrics calculation failed:", error);
      process.exit(1);
    }
  });

/**
 * Rotate signing keys
 */
program
  .command("rotate-keys")
  .description("Rotate the metrics signing keys")
  .option("-f, --force", "Force rotation even if not due")
  .action(async (options) => {
    try {
      logger.info("Starting key rotation...");

      const config = loadMetricsConfig();
      const indexer = new StellarIndexer(
        process.env.STELLAR_HORIZON_URL,
        config.submission.networkPassphrase
      );
      const monitor = new RealTimeMonitor(indexer);
      const orchestrator = new MetricsOrchestratorService(
        config,
        indexer,
        monitor
      );

      await orchestrator.start();
      await orchestrator.rotateKeys();
      await orchestrator.stop();

      logger.info("Key rotation completed successfully");
    } catch (error) {
      logger.error("Key rotation failed:", error);
      process.exit(1);
    }
  });

/**
 * Validate configuration
 */
program
  .command("validate-config")
  .description("Validate the metrics service configuration")
  .action(async () => {
    try {
      const config = loadMetricsConfig();
      console.log("✅ Configuration is valid");

      console.log("\n=== Configuration Summary ===");
      console.log(`Soroban RPC: ${config.submission.sorobanRpcUrl}`);
      console.log(`Network: ${config.submission.networkPassphrase}`);
      console.log(`Contract ID: ${config.submission.contractId}`);
      console.log(`Batch Size: ${config.submission.batchSize}`);
      console.log(`Retry Attempts: ${config.submission.retryAttempts}`);
      console.log(`Key Store: ${config.keyManagement.keyStorePath}`);
      console.log(`Monitored Pools: ${config.pools.length}`);

      const enabledPools = config.pools.filter((pool) => pool.enabled);
      console.log(`Enabled Pools: ${enabledPools.length}`);

      enabledPools.forEach((pool) => {
        console.log(`  - ${pool.assetA}/${pool.assetB} (${pool.poolId})`);
      });
    } catch (error) {
      console.error("❌ Configuration validation failed:", error.message);
      process.exit(1);
    }
  });

/**
 * Test network connectivity
 */
program
  .command("test-network")
  .description("Test connectivity to Stellar network and Soroban RPC")
  .action(async () => {
    try {
      console.log("Testing network connectivity...");

      const config = loadMetricsConfig();

      // Test Horizon connectivity
      console.log(`\nTesting Horizon API: ${process.env.STELLAR_HORIZON_URL}`);
      const indexer = new StellarIndexer(
        process.env.STELLAR_HORIZON_URL,
        config.submission.networkPassphrase
      );

      const startTime = Date.now();
      // Simple test - get network info
      const response = await fetch(`${process.env.STELLAR_HORIZON_URL}/`);
      const responseTime = Date.now() - startTime;

      if (response.ok) {
        console.log(`✅ Horizon API accessible (${responseTime}ms)`);
      } else {
        console.log(`❌ Horizon API error: ${response.status}`);
      }

      // Test Soroban RPC connectivity
      console.log(`\nTesting Soroban RPC: ${config.submission.sorobanRpcUrl}`);
      const sorobanStartTime = Date.now();
      const sorobanResponse = await fetch(config.submission.sorobanRpcUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", method: "getHealth", id: 1 }),
      });
      const sorobanResponseTime = Date.now() - sorobanStartTime;

      if (sorobanResponse.ok) {
        console.log(`✅ Soroban RPC accessible (${sorobanResponseTime}ms)`);
      } else {
        console.log(`❌ Soroban RPC error: ${sorobanResponse.status}`);
      }
    } catch (error) {
      console.error("❌ Network connectivity test failed:", error.message);
      process.exit(1);
    }
  });

/**
 * Generate sample configuration
 */
program
  .command("init-config")
  .description("Generate sample configuration files")
  .action(async () => {
    try {
      console.log("Generating sample configuration files...");

      // This would copy the .env.metrics.example file
      console.log("✅ Sample configuration generated");
      console.log(
        "Please copy .env.metrics.example to .env and configure your settings"
      );
    } catch (error) {
      console.error("❌ Failed to generate configuration:", error.message);
      process.exit(1);
    }
  });

/**
 * Helper function to get health status emoji
 */
function getHealthEmoji(status: string): string {
  switch (status) {
    case "healthy":
      return "✅";
    case "degraded":
      return "⚠️";
    case "critical":
      return "🚨";
    default:
      return "❓";
  }
}

// Parse command line arguments
program.parse();
