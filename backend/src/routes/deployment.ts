/**
 * Deployment and Configuration Management API Routes
 * Provides endpoints for deployment verification, configuration management, and system monitoring
 */

import { Router, Request, Response } from "express";
import { asyncHandler } from "../middleware/error-handler";
import { logger } from "../utils/logger";
import { db } from "../config/database";
import fs from "fs/promises";
import path from "path";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

export function createDeploymentRoutes(): Router {
  const router = Router();

  /**
   * GET /deployment/status - Get current deployment status
   */
  router.get(
    "/status",
    asyncHandler(async (req: Request, res: Response) => {
      const deploymentStatus = await getDeploymentStatus();

      res.json({
        status: "success",
        data: deploymentStatus,
      });
    })
  );

  /**
   * GET /deployment/contracts - Get deployed contract information
   */
  router.get(
    "/contracts",
    asyncHandler(async (req: Request, res: Response) => {
      const contractInfo = await getContractInformation();

      res.json({
        status: "success",
        data: contractInfo,
      });
    })
  );

  /**
   * GET /deployment/configuration - Get current configuration
   */
  router.get(
    "/configuration",
    asyncHandler(async (req: Request, res: Response) => {
      const configuration = await getCurrentConfiguration();

      res.json({
        status: "success",
        data: configuration,
      });
    })
  );

  /**
   * POST /deployment/verify - Verify deployment integrity
   */
  router.post(
    "/verify",
    asyncHandler(async (req: Request, res: Response) => {
      const verificationResult = await verifyDeployment();

      const statusCode = verificationResult.success ? 200 : 500;

      res.status(statusCode).json({
        status: verificationResult.success ? "success" : "error",
        data: verificationResult,
      });
    })
  );

  /**
   * POST /deployment/smoke-test - Run deployment smoke tests
   */
  router.post(
    "/smoke-test",
    asyncHandler(async (req: Request, res: Response) => {
      const environment =
        req.body.environment || process.env.NODE_ENV || "development";

      logger.info("Running smoke tests", { environment, requestedBy: req.ip });

      try {
        const smokeTestResult = await runSmokeTests(environment);

        res.json({
          status: smokeTestResult.success ? "success" : "error",
          data: smokeTestResult,
        });
      } catch (error) {
        logger.error("Smoke test execution failed:", error);
        res.status(500).json({
          status: "error",
          message: "Failed to execute smoke tests",
          error: error instanceof Error ? error.message : "Unknown error",
        });
      }
    })
  );

  /**
   * GET /deployment/environment - Get environment information
   */
  router.get(
    "/environment",
    asyncHandler(async (req: Request, res: Response) => {
      const environmentInfo = await getEnvironmentInformation();

      res.json({
        status: "success",
        data: environmentInfo,
      });
    })
  );

  /**
   * GET /deployment/network-status - Get Stellar network connectivity status
   */
  router.get(
    "/network-status",
    asyncHandler(async (req: Request, res: Response) => {
      const networkStatus = await checkNetworkConnectivity();

      res.json({
        status: "success",
        data: networkStatus,
      });
    })
  );

  /**
   * GET /deployment/upgrade-history - Get contract upgrade history
   */
  router.get(
    "/upgrade-history",
    asyncHandler(async (req: Request, res: Response) => {
      const upgradeHistory = await getUpgradeHistory();

      res.json({
        status: "success",
        data: upgradeHistory,
      });
    })
  );

  /**
   * POST /deployment/backup-config - Create configuration backup
   */
  router.post(
    "/backup-config",
    asyncHandler(async (req: Request, res: Response) => {
      const backupResult = await createConfigurationBackup();

      res.json({
        status: "success",
        data: backupResult,
      });
    })
  );

  /**
   * GET /deployment/system-info - Get comprehensive system information
   */
  router.get(
    "/system-info",
    asyncHandler(async (req: Request, res: Response) => {
      const systemInfo = await getSystemInformation();

      res.json({
        status: "success",
        data: systemInfo,
      });
    })
  );

  return router;
}

/**
 * Get current deployment status
 */
async function getDeploymentStatus(): Promise<any> {
  try {
    const deploymentStatePath = path.join(
      process.cwd(),
      "../.deployment-state.json"
    );

    let deploymentState = {};
    try {
      const stateContent = await fs.readFile(deploymentStatePath, "utf-8");
      deploymentState = JSON.parse(stateContent);
    } catch (error) {
      // Deployment state file doesn't exist or is invalid
    }

    const upgradeStatePath = path.join(process.cwd(), "../.upgrade-state.json");

    let upgradeState = {};
    try {
      const upgradeContent = await fs.readFile(upgradeStatePath, "utf-8");
      upgradeState = JSON.parse(upgradeContent);
    } catch (error) {
      // Upgrade state file doesn't exist or is invalid
    }

    return {
      deployment: deploymentState,
      upgrade: upgradeState,
      timestamp: new Date().toISOString(),
    };
  } catch (error) {
    logger.error("Failed to get deployment status:", error);
    throw error;
  }
}

/**
 * Get deployed contract information
 */
async function getContractInformation(): Promise<any> {
  const contracts = {
    incentiveManager: process.env.INCENTIVE_MANAGER_CONTRACT || null,
    governanceConfig: process.env.GOVERNANCE_CONFIG_CONTRACT || null,
  };

  const contractInfo = {
    contracts,
    network: process.env.STELLAR_NETWORK || "unknown",
    horizonUrl: process.env.HORIZON_URL || "unknown",
    sorobanRpcUrl: process.env.SOROBAN_RPC_URL || "unknown",
    verified: false,
    verificationResults: {},
  };

  // Verify contracts if addresses are available
  if (contracts.incentiveManager && contracts.governanceConfig) {
    try {
      const verificationResults = await verifyContractAddresses(contracts);
      contractInfo.verified = verificationResults.allValid;
      contractInfo.verificationResults = verificationResults;
    } catch (error) {
      logger.error("Contract verification failed:", error);
    }
  }

  return contractInfo;
}

/**
 * Get current configuration
 */
async function getCurrentConfiguration(): Promise<any> {
  const configuration = {
    environment: process.env.NODE_ENV || "development",
    port: process.env.PORT || "3001",
    logLevel: process.env.LOG_LEVEL || "info",
    database: {
      url: process.env.DATABASE_URL ? "[REDACTED]" : null,
      host: process.env.DB_HOST || null,
      port: process.env.DB_PORT || null,
      name: process.env.DB_NAME || null,
    },
    stellar: {
      network: process.env.STELLAR_NETWORK || null,
      horizonUrl: process.env.HORIZON_URL || null,
      sorobanRpcUrl: process.env.SOROBAN_RPC_URL || null,
    },
    api: {
      rateLimit: process.env.API_RATE_LIMIT || null,
      jwtSecret: process.env.JWT_SECRET ? "[CONFIGURED]" : "[NOT_CONFIGURED]",
    },
    metrics: {
      updateInterval: process.env.METRICS_UPDATE_INTERVAL || null,
      signingKey: process.env.SIGNATURE_PRIVATE_KEY
        ? "[CONFIGURED]"
        : "[NOT_CONFIGURED]",
    },
    contracts: {
      incentiveManager: process.env.INCENTIVE_MANAGER_CONTRACT || null,
      governanceConfig: process.env.GOVERNANCE_CONFIG_CONTRACT || null,
    },
  };

  return configuration;
}

/**
 * Verify deployment integrity
 */
async function verifyDeployment(): Promise<any> {
  const verificationResults: {
    success: boolean;
    checks: Array<{
      name: string;
      status: string;
      details: any;
    }>;
    errors: string[];
    warnings: string[];
  } = {
    success: true,
    checks: [],
    errors: [],
    warnings: [],
  };

  // Check 1: Database connectivity
  try {
    const dbHealth = await db.healthCheck();
    verificationResults.checks.push({
      name: "Database Connectivity",
      status: dbHealth.status === "healthy" ? "pass" : "fail",
      details: dbHealth,
    });

    if (dbHealth.status !== "healthy") {
      verificationResults.success = false;
      verificationResults.errors.push("Database is not healthy");
    }
  } catch (error) {
    verificationResults.success = false;
    verificationResults.checks.push({
      name: "Database Connectivity",
      status: "fail",
      details: {
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });
    verificationResults.errors.push("Database connectivity check failed");
  }

  // Check 2: Contract addresses
  const contracts = {
    incentiveManager: process.env.INCENTIVE_MANAGER_CONTRACT,
    governanceConfig: process.env.GOVERNANCE_CONFIG_CONTRACT,
  };

  if (!contracts.incentiveManager || !contracts.governanceConfig) {
    verificationResults.success = false;
    verificationResults.checks.push({
      name: "Contract Configuration",
      status: "fail",
      details: {
        missing: Object.keys(contracts).filter(
          (k) => !contracts[k as keyof typeof contracts]
        ),
      },
    });
    verificationResults.errors.push("Contract addresses not configured");
  } else {
    try {
      const contractVerification = await verifyContractAddresses(contracts);
      verificationResults.checks.push({
        name: "Contract Verification",
        status: contractVerification.allValid ? "pass" : "fail",
        details: contractVerification,
      });

      if (!contractVerification.allValid) {
        verificationResults.success = false;
        verificationResults.errors.push("Contract verification failed");
      }
    } catch (error) {
      verificationResults.success = false;
      verificationResults.checks.push({
        name: "Contract Verification",
        status: "fail",
        details: {
          error: error instanceof Error ? error.message : "Unknown error",
        },
      });
      verificationResults.errors.push("Contract verification check failed");
    }
  }

  // Check 3: Network connectivity
  try {
    const networkStatus = await checkNetworkConnectivity();
    const allNetworksHealthy = Object.values(networkStatus).every(
      (status: any) => status.status === "healthy"
    );

    verificationResults.checks.push({
      name: "Network Connectivity",
      status: allNetworksHealthy ? "pass" : "fail",
      details: networkStatus,
    });

    if (!allNetworksHealthy) {
      verificationResults.warnings.push(
        "Some network endpoints are not accessible"
      );
    }
  } catch (error) {
    verificationResults.checks.push({
      name: "Network Connectivity",
      status: "fail",
      details: {
        error: error instanceof Error ? error.message : "Unknown error",
      },
    });
    verificationResults.warnings.push("Network connectivity check failed");
  }

  // Check 4: Required environment variables
  const requiredEnvVars = [
    "NODE_ENV",
    "STELLAR_NETWORK",
    "HORIZON_URL",
    "SOROBAN_RPC_URL",
  ];

  const missingEnvVars = requiredEnvVars.filter(
    (varName) => !process.env[varName]
  );

  if (missingEnvVars.length > 0) {
    verificationResults.checks.push({
      name: "Environment Variables",
      status: "fail",
      details: { missing: missingEnvVars },
    });
    verificationResults.errors.push(
      `Missing required environment variables: ${missingEnvVars.join(", ")}`
    );
    verificationResults.success = false;
  } else {
    verificationResults.checks.push({
      name: "Environment Variables",
      status: "pass",
      details: { message: "All required environment variables are set" },
    });
  }

  return verificationResults;
}

/**
 * Run smoke tests
 */
async function runSmokeTests(environment: string): Promise<any> {
  const scriptsDir = path.join(process.cwd(), "../scripts");
  const smokeTestScript = path.join(scriptsDir, "smoke-tests.sh");

  try {
    // Check if smoke test script exists
    await fs.access(smokeTestScript);

    // Execute smoke tests
    const { stdout, stderr } = await execAsync(
      `bash "${smokeTestScript}" "${environment}"`,
      {
        cwd: scriptsDir,
        timeout: 300000, // 5 minutes timeout
      }
    );

    return {
      success: true,
      environment,
      output: stdout,
      errors: stderr || null,
      timestamp: new Date().toISOString(),
    };
  } catch (error: any) {
    logger.error("Smoke test execution failed:", error);

    return {
      success: false,
      environment,
      output: error.stdout || null,
      errors: error.stderr || error.message,
      timestamp: new Date().toISOString(),
    };
  }
}

/**
 * Get environment information
 */
async function getEnvironmentInformation(): Promise<any> {
  const environmentInfo: any = {
    nodeVersion: process.version,
    platform: process.platform,
    architecture: process.arch,
    uptime: process.uptime(),
    memoryUsage: process.memoryUsage(),
    environment: process.env.NODE_ENV || "development",
    workingDirectory: process.cwd(),
    timestamp: new Date().toISOString(),
  };

  // Add Git information if available
  try {
    const { stdout: gitCommit } = await execAsync("git rev-parse HEAD", {
      timeout: 5000,
    });
    const { stdout: gitBranch } = await execAsync(
      "git rev-parse --abbrev-ref HEAD",
      { timeout: 5000 }
    );

    environmentInfo.git = {
      commit: gitCommit.trim(),
      branch: gitBranch.trim(),
    };
  } catch (error) {
    // Git information not available
  }

  return environmentInfo;
}

/**
 * Check network connectivity
 */
async function checkNetworkConnectivity(): Promise<any> {
  const networkEndpoints = {
    horizon: process.env.HORIZON_URL || "https://horizon-testnet.stellar.org",
    soroban:
      process.env.SOROBAN_RPC_URL || "https://soroban-testnet.stellar.org",
  };

  const networkStatus: any = {};

  for (const [name, url] of Object.entries(networkEndpoints)) {
    try {
      const startTime = Date.now();
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000);

      const response = await fetch(url, {
        method: "GET",
        signal: controller.signal,
      });

      clearTimeout(timeoutId);
      const responseTime = Date.now() - startTime;

      networkStatus[name] = {
        status: response.ok ? "healthy" : "unhealthy",
        url,
        responseCode: response.status,
        responseTime,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      networkStatus[name] = {
        status: "unhealthy",
        url,
        error: error instanceof Error ? error.message : "Unknown error",
        timestamp: new Date().toISOString(),
      };
    }
  }

  return networkStatus;
}

/**
 * Get upgrade history
 */
async function getUpgradeHistory(): Promise<any> {
  try {
    const backupDir = path.join(process.cwd(), "../contract-backups");

    try {
      const backupEntries = await fs.readdir(backupDir);
      const upgradeHistory = [];

      for (const entry of backupEntries) {
        if (entry.startsWith("upgrade-")) {
          const entryPath = path.join(backupDir, entry);
          const stats = await fs.stat(entryPath);

          if (stats.isDirectory()) {
            // Try to read deployment state from backup
            const deploymentStatePath = path.join(
              entryPath,
              "deployment-state.json"
            );
            let deploymentState = null;

            try {
              const stateContent = await fs.readFile(
                deploymentStatePath,
                "utf-8"
              );
              deploymentState = JSON.parse(stateContent);
            } catch (error) {
              // Backup doesn't have deployment state
            }

            upgradeHistory.push({
              timestamp: entry.replace("upgrade-", ""),
              backupPath: entry,
              created: stats.birthtime,
              deploymentState,
            });
          }
        }
      }

      return {
        history: upgradeHistory.sort(
          (a, b) =>
            new Date(b.created).getTime() - new Date(a.created).getTime()
        ),
        totalUpgrades: upgradeHistory.length,
      };
    } catch (error) {
      return {
        history: [],
        totalUpgrades: 0,
        message: "No upgrade history found",
      };
    }
  } catch (error) {
    logger.error("Failed to get upgrade history:", error);
    throw error;
  }
}

/**
 * Create configuration backup
 */
async function createConfigurationBackup(): Promise<any> {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), "../config-backups");
  const backupPath = path.join(backupDir, `config-backup-${timestamp}`);

  try {
    // Create backup directory
    await fs.mkdir(backupPath, { recursive: true });

    // Backup environment files
    const configFiles = [
      "../backend/.env",
      "../backend/.env.development",
      "../backend/.env.testnet",
      "../backend/.env.mainnet",
    ];

    const backedUpFiles = [];

    for (const configFile of configFiles) {
      const fullPath = path.join(process.cwd(), configFile);

      try {
        await fs.access(fullPath);
        const fileName = path.basename(configFile);
        const backupFilePath = path.join(backupPath, fileName);
        await fs.copyFile(fullPath, backupFilePath);
        backedUpFiles.push(fileName);
      } catch (error) {
        // File doesn't exist, skip
      }
    }

    // Backup deployment state
    const deploymentStatePath = path.join(
      process.cwd(),
      "../.deployment-state.json"
    );
    try {
      await fs.access(deploymentStatePath);
      await fs.copyFile(
        deploymentStatePath,
        path.join(backupPath, "deployment-state.json")
      );
      backedUpFiles.push("deployment-state.json");
    } catch (error) {
      // Deployment state doesn't exist
    }

    return {
      success: true,
      backupPath,
      timestamp,
      backedUpFiles,
      message: `Configuration backup created successfully`,
    };
  } catch (error) {
    logger.error("Failed to create configuration backup:", error);
    throw error;
  }
}

/**
 * Get comprehensive system information
 */
async function getSystemInformation(): Promise<any> {
  const [
    deploymentStatus,
    contractInfo,
    configuration,
    environmentInfo,
    networkStatus,
  ] = await Promise.all([
    getDeploymentStatus(),
    getContractInformation(),
    getCurrentConfiguration(),
    getEnvironmentInformation(),
    checkNetworkConnectivity(),
  ]);

  return {
    deployment: deploymentStatus,
    contracts: contractInfo,
    configuration,
    environment: environmentInfo,
    network: networkStatus,
    timestamp: new Date().toISOString(),
  };
}

/**
 * Verify contract addresses
 */
async function verifyContractAddresses(contracts: any): Promise<any> {
  const verificationResults: {
    allValid: boolean;
    contracts: Record<string, any>;
  } = {
    allValid: true,
    contracts: {},
  };

  for (const [name, address] of Object.entries(contracts)) {
    if (typeof address === "string") {
      // Basic format validation
      const isValidFormat = /^C[A-Z0-9]{55}$/.test(address);

      verificationResults.contracts[name] = {
        address,
        validFormat: isValidFormat,
        accessible: false, // Would need Stellar SDK to actually verify
      };

      if (!isValidFormat) {
        verificationResults.allValid = false;
      }
    }
  }

  return verificationResults;
}
