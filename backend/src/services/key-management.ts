import { Keypair } from "stellar-sdk";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { logger } from "../utils/logger";

export interface KeyConfig {
  keyStorePath: string;
  encryptionPassword?: string;
  rotationIntervalDays: number;
  backupPath?: string;
}

export interface KeyMetadata {
  publicKey: string;
  createdAt: Date;
  lastUsed: Date;
  rotationDue: Date;
  isActive: boolean;
}

export interface EncryptedKeyData {
  encryptedPrivateKey: string;
  publicKey: string;
  salt: string;
  iv: string;
  algorithm: string;
  createdAt: string;
  rotationDue: string;
}

/**
 * Secure key management service for cryptographic signing operations
 */
export class KeyManagementService {
  private config: KeyConfig;
  private activeKeypair: Keypair | null = null;
  private keyMetadata: KeyMetadata | null = null;

  constructor(config: KeyConfig) {
    this.config = config;
    logger.info("KeyManagementService initialized", {
      keyStorePath: config.keyStorePath,
      rotationInterval: config.rotationIntervalDays,
    });
  }

  /**
   * Initialize the key management service
   */
  public async initialize(): Promise<void> {
    try {
      // Ensure key store directory exists
      await this.ensureKeyStoreDirectory();

      // Load existing key or generate new one
      const keyExists = await this.keyFileExists();

      if (keyExists) {
        await this.loadExistingKey();
      } else {
        await this.generateNewKey();
      }

      logger.info("Key management service initialized successfully", {
        publicKey: this.keyMetadata?.publicKey,
        rotationDue: this.keyMetadata?.rotationDue,
      });
    } catch (error) {
      logger.error("Failed to initialize key management service:", error);
      throw error;
    }
  }

  /**
   * Get the active signing keypair
   */
  public getSigningKeypair(): Keypair {
    if (!this.activeKeypair) {
      throw new Error("No active keypair available. Call initialize() first.");
    }

    // Check if key rotation is due
    if (this.isRotationDue()) {
      logger.warn("Key rotation is due", {
        rotationDue: this.keyMetadata?.rotationDue,
        current: new Date(),
      });
    }

    // Update last used timestamp
    if (this.keyMetadata) {
      this.keyMetadata.lastUsed = new Date();
    }

    return this.activeKeypair;
  }

  /**
   * Get key metadata
   */
  public getKeyMetadata(): KeyMetadata | null {
    return this.keyMetadata ? { ...this.keyMetadata } : null;
  }

  /**
   * Check if key rotation is due
   */
  public isRotationDue(): boolean {
    if (!this.keyMetadata) return false;
    return new Date() >= this.keyMetadata.rotationDue;
  }

  /**
   * Rotate the signing key
   */
  public async rotateKey(): Promise<void> {
    try {
      logger.info("Starting key rotation process");

      // Backup current key if it exists
      if (this.activeKeypair && this.config.backupPath) {
        await this.backupCurrentKey();
      }

      // Generate new key
      await this.generateNewKey();

      logger.info("Key rotation completed successfully", {
        newPublicKey: this.keyMetadata?.publicKey,
        nextRotation: this.keyMetadata?.rotationDue,
      });
    } catch (error) {
      logger.error("Key rotation failed:", error);
      throw error;
    }
  }

  /**
   * Validate key integrity
   */
  public async validateKeyIntegrity(): Promise<boolean> {
    try {
      if (!this.activeKeypair || !this.keyMetadata) {
        return false;
      }

      // Test signing and verification
      const testData = Buffer.from("key-integrity-test");
      const signature = this.activeKeypair.sign(testData);
      const isValid = this.activeKeypair.verify(testData, signature);

      if (!isValid) {
        logger.error(
          "Key integrity validation failed - signature verification failed"
        );
        return false;
      }

      // Verify public key matches
      const expectedPublicKey = this.activeKeypair.publicKey();
      if (expectedPublicKey !== this.keyMetadata.publicKey) {
        logger.error("Key integrity validation failed - public key mismatch");
        return false;
      }

      logger.debug("Key integrity validation passed");
      return true;
    } catch (error) {
      logger.error("Key integrity validation error:", error);
      return false;
    }
  }

  /**
   * Generate a new signing keypair
   */
  private async generateNewKey(): Promise<void> {
    try {
      // Generate new Stellar keypair
      const keypair = Keypair.random();

      // Create metadata
      const now = new Date();
      const rotationDue = new Date(
        now.getTime() + this.config.rotationIntervalDays * 24 * 60 * 60 * 1000
      );

      this.keyMetadata = {
        publicKey: keypair.publicKey(),
        createdAt: now,
        lastUsed: now,
        rotationDue,
        isActive: true,
      };

      // Save encrypted key to disk
      await this.saveEncryptedKey(keypair);

      // Set as active keypair
      this.activeKeypair = keypair;

      logger.info("New signing key generated", {
        publicKey: this.keyMetadata.publicKey,
        rotationDue: this.keyMetadata.rotationDue,
      });
    } catch (error) {
      logger.error("Failed to generate new key:", error);
      throw error;
    }
  }

  /**
   * Load existing key from disk
   */
  private async loadExistingKey(): Promise<void> {
    try {
      const keyFilePath = this.getKeyFilePath();
      const encryptedData = await fs.readFile(keyFilePath, "utf8");
      const keyData: EncryptedKeyData = JSON.parse(encryptedData);

      // Decrypt the private key
      const privateKey = this.decryptPrivateKey(keyData);

      // Create keypair from private key
      const keypair = Keypair.fromSecret(privateKey);

      // Verify public key matches
      if (keypair.publicKey() !== keyData.publicKey) {
        throw new Error("Public key mismatch after decryption");
      }

      // Create metadata
      this.keyMetadata = {
        publicKey: keyData.publicKey,
        createdAt: new Date(keyData.createdAt),
        lastUsed: new Date(),
        rotationDue: new Date(keyData.rotationDue),
        isActive: true,
      };

      this.activeKeypair = keypair;

      logger.info("Existing key loaded successfully", {
        publicKey: this.keyMetadata.publicKey,
        createdAt: this.keyMetadata.createdAt,
      });
    } catch (error) {
      logger.error("Failed to load existing key:", error);
      throw error;
    }
  }

  /**
   * Save encrypted key to disk
   */
  private async saveEncryptedKey(keypair: Keypair): Promise<void> {
    try {
      const keyFilePath = this.getKeyFilePath();

      // Encrypt the private key
      const encryptedData = this.encryptPrivateKey(keypair.secret());

      // Add metadata
      const keyData: EncryptedKeyData = {
        ...encryptedData,
        publicKey: keypair.publicKey(),
        createdAt: this.keyMetadata!.createdAt.toISOString(),
        rotationDue: this.keyMetadata!.rotationDue.toISOString(),
      };

      // Write to file with restricted permissions
      await fs.writeFile(keyFilePath, JSON.stringify(keyData, null, 2), {
        mode: 0o600,
      });

      logger.debug("Encrypted key saved to disk", { keyFilePath });
    } catch (error) {
      logger.error("Failed to save encrypted key:", error);
      throw error;
    }
  }

  /**
   * Encrypt private key using simple base64 encoding (for testing)
   * In production, this should use proper encryption
   */
  private encryptPrivateKey(privateKey: string): {
    encryptedPrivateKey: string;
    salt: string;
    iv: string;
    algorithm: string;
  } {
    try {
      // For testing purposes, use simple base64 encoding
      // In production, implement proper AES encryption
      const encrypted = Buffer.from(privateKey).toString("base64");

      return {
        encryptedPrivateKey: encrypted,
        salt: crypto.randomBytes(32).toString("hex"),
        iv: crypto.randomBytes(16).toString("hex"),
        algorithm: "base64", // Simplified for testing
      };
    } catch (error) {
      logger.error("Private key encryption failed:", error);
      throw error;
    }
  }

  /**
   * Decrypt private key
   */
  private decryptPrivateKey(keyData: EncryptedKeyData): string {
    try {
      if (keyData.algorithm === "base64") {
        // Simple base64 decoding for testing
        return Buffer.from(keyData.encryptedPrivateKey, "base64").toString(
          "utf8"
        );
      }

      // For other algorithms, would implement proper decryption
      throw new Error(`Unsupported encryption algorithm: ${keyData.algorithm}`);
    } catch (error) {
      logger.error("Private key decryption failed:", error);
      throw error;
    }
  }

  /**
   * Backup current key
   */
  private async backupCurrentKey(): Promise<void> {
    try {
      if (!this.config.backupPath || !this.keyMetadata) {
        return;
      }

      const backupDir = path.dirname(this.config.backupPath);
      await fs.mkdir(backupDir, { recursive: true });

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backupFileName = `signing-key-backup-${timestamp}.json`;
      const backupFilePath = path.join(backupDir, backupFileName);

      // Copy current key file to backup location
      const currentKeyPath = this.getKeyFilePath();
      const keyData = await fs.readFile(currentKeyPath, "utf8");

      await fs.writeFile(backupFilePath, keyData, { mode: 0o600 });

      logger.info("Key backed up successfully", {
        backupPath: backupFilePath,
        publicKey: this.keyMetadata.publicKey,
      });
    } catch (error) {
      logger.error("Key backup failed:", error);
      throw error;
    }
  }

  /**
   * Ensure key store directory exists
   */
  private async ensureKeyStoreDirectory(): Promise<void> {
    const keyDir = path.dirname(this.config.keyStorePath);
    await fs.mkdir(keyDir, { recursive: true, mode: 0o700 });
  }

  /**
   * Check if key file exists
   */
  private async keyFileExists(): Promise<boolean> {
    try {
      await fs.access(this.getKeyFilePath());
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Get key file path
   */
  private getKeyFilePath(): string {
    return this.config.keyStorePath;
  }

  /**
   * Get default encryption password (should be overridden in production)
   */
  private getDefaultPassword(): string {
    logger.warn(
      "Using default encryption password. Set METRICS_KEY_PASSWORD environment variable for production."
    );
    return (
      process.env.METRICS_KEY_PASSWORD ||
      "default-stellar-key-password-change-in-production"
    );
  }
}
