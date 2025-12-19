import express from "express";
import cors from "cors";
import helmet from "helmet";
import dotenv from "dotenv";
import { logger } from "./utils/logger";
import { db } from "./config/database";
import { migrationRunner } from "./migrations/migration-runner";
import apiRoutes from "./routes";
import { createErrorHandler, asyncHandler } from "./middleware/error-handler";
import { HealthMonitorService } from "./services/health-monitor";
import { createHealthRoutes } from "./routes/health";
import { StellarIndexer } from "./services/stellar-indexer";
import { MetricsSubmissionService } from "./services/metrics-submission";

// Load environment variables
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Initialize error handling and health monitoring
const errorHandler = createErrorHandler({
  includeStackTrace: process.env.NODE_ENV === "development",
  logErrors: true,
  enableRecoveryActions: true,
  enableMetrics: true,
});

const healthMonitor = new HealthMonitorService({
  checkInterval: 30000, // 30 seconds
  alertConfig: {
    enableAlerts: process.env.ENABLE_ALERTS === "true",
    alertThresholds: {
      responseTime: 5000, // 5 seconds
      errorRate: 0.1, // 10%
      consecutiveFailures: 3,
    },
    alertChannels: ["log"],
    webhookUrl: process.env.ALERT_WEBHOOK_URL,
  },
});

// Middleware
app.use(helmet());
app.use(
  cors({
    origin: process.env.FRONTEND_URL || "http://localhost:3000",
    credentials: true,
  })
);
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

// Request logging middleware with request ID
app.use((req, res, next) => {
  const requestId = `req_${Date.now()}_${Math.random()
    .toString(36)
    .substr(2, 9)}`;
  req.headers["x-request-id"] = requestId;

  logger.info("API Request", {
    requestId,
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.get("User-Agent"),
  });
  next();
});

// Health check endpoint
app.get("/health", async (req, res) => {
  try {
    const dbHealth = await db.healthCheck();
    res.json({
      status: "OK",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      uptime: process.uptime(),
      database: {
        status: dbHealth.status,
        latency: dbHealth.latency,
      },
    });
  } catch (error) {
    res.status(503).json({
      status: "ERROR",
      timestamp: new Date().toISOString(),
      version: "1.0.0",
      uptime: process.uptime(),
      database: {
        status: "unhealthy",
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });
  }
});

// Mount health routes
app.use("/api/v1/health", createHealthRoutes(healthMonitor, errorHandler));

// Mount API routes
app.use("/api/v1", apiRoutes);

// Enhanced error handling middleware
app.use(errorHandler.handle);

// 404 handler
app.use("*", (req, res) => {
  res.status(404).json({ error: "Route not found" });
});

// Initialize database and start server
async function startServer() {
  try {
    // Initialize database connection
    await db.initialize();
    logger.info("Database connection established");

    // Run pending migrations
    const migrationResult = await migrationRunner.runMigrations();
    if (migrationResult.applied.length > 0) {
      logger.info(
        `Applied ${migrationResult.applied.length} database migrations`
      );
    }

    // Initialize services with error handling
    const stellarIndexer = new StellarIndexer(
      process.env.HORIZON_URL,
      process.env.STELLAR_NETWORK_PASSPHRASE
    );

    // Register services with health monitor
    healthMonitor.registerService("database", db, async () => {
      const health = await db.healthCheck();
      if (health.status !== "healthy") {
        throw new Error(`Database unhealthy: ${health.status}`);
      }
      return health;
    });

    healthMonitor.registerService("stellar_indexer", stellarIndexer);

    // Start the server
    app.listen(PORT, "0.0.0.0", () => {
      logger.info(`Server running on port ${PORT}`, {
        port: PORT,
        host: "0.0.0.0",
        environment: process.env.NODE_ENV,
        healthMonitoring: true,
        errorHandling: true,
      });
    });
  } catch (error) {
    logger.error("Failed to start server:", error);
    process.exit(1);
  }
}

// Handle graceful shutdown
process.on("SIGTERM", async () => {
  logger.info("SIGTERM received, shutting down gracefully");

  try {
    // Cleanup health monitor
    healthMonitor.destroy();

    // Close database connection
    await db.close();

    logger.info("Graceful shutdown completed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown:", error);
    process.exit(1);
  }
});

process.on("SIGINT", async () => {
  logger.info("SIGINT received, shutting down gracefully");

  try {
    // Cleanup health monitor
    healthMonitor.destroy();

    // Close database connection
    await db.close();

    logger.info("Graceful shutdown completed");
    process.exit(0);
  } catch (error) {
    logger.error("Error during shutdown:", error);
    process.exit(1);
  }
});

// Handle uncaught exceptions
process.on("uncaughtException", (error) => {
  logger.error("Uncaught Exception:", error);

  // Attempt graceful shutdown
  setTimeout(() => {
    process.exit(1);
  }, 5000);

  // Cleanup
  healthMonitor.destroy();
  db.close().catch(() => {});
});

// Handle unhandled promise rejections
process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at:", promise, "reason:", reason);

  // Attempt graceful shutdown
  setTimeout(() => {
    process.exit(1);
  }, 5000);

  // Cleanup
  healthMonitor.destroy();
  db.close().catch(() => {});
});

// Start the server
startServer();

export default app;
