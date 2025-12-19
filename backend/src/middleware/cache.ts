import { Request, Response, NextFunction } from "express";
import { logger } from "../utils/logger";

interface CacheEntry {
  data: any;
  timestamp: number;
  ttl: number;
}

class MemoryCache {
  private cache = new Map<string, CacheEntry>();
  private maxSize = 1000; // Maximum number of cached entries

  set(key: string, data: any, ttlSeconds: number = 300): void {
    // Remove oldest entries if cache is full
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey) {
        this.cache.delete(oldestKey);
      }
    }

    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      ttl: ttlSeconds * 1000,
    });
  }

  get(key: string): any | null {
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    // Check if entry has expired
    if (Date.now() - entry.timestamp > entry.ttl) {
      this.cache.delete(key);
      return null;
    }

    return entry.data;
  }

  delete(key: string): void {
    this.cache.delete(key);
  }

  clear(): void {
    this.cache.clear();
  }

  size(): number {
    return this.cache.size;
  }

  // Clean up expired entries
  cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.ttl) {
        this.cache.delete(key);
      }
    }
  }
}

export const cache = new MemoryCache();

// Cleanup expired entries every 5 minutes
const cleanupInterval = setInterval(() => {
  cache.cleanup();
}, 5 * 60 * 1000);

// Export cleanup interval for testing
export { cleanupInterval };

export const cacheMiddleware = (ttlSeconds: number = 300) => {
  return (req: Request, res: Response, next: NextFunction) => {
    // Only cache GET requests
    if (req.method !== "GET") {
      return next();
    }

    const cacheKey = `${req.originalUrl}:${JSON.stringify(req.query)}`;
    const cachedData = cache.get(cacheKey);

    if (cachedData) {
      logger.debug("Cache hit", { key: cacheKey });
      res.set("X-Cache", "HIT");
      return res.json(cachedData);
    }

    // Store original json method
    const originalJson = res.json;

    // Override json method to cache the response
    res.json = function (data: any) {
      // Only cache successful responses
      if (res.statusCode === 200) {
        cache.set(cacheKey, data, ttlSeconds);
        logger.debug("Cache set", { key: cacheKey, ttl: ttlSeconds });
      }

      res.set("X-Cache", "MISS");
      return originalJson.call(this, data);
    };

    next();
  };
};

export const invalidateCache = (pattern?: string) => {
  if (!pattern) {
    cache.clear();
    logger.info("Cache cleared completely");
    return;
  }

  // Simple pattern matching - could be enhanced with regex
  const keys = Array.from((cache as any).cache.keys()) as string[];
  const keysToDelete = keys.filter((key: string) => key.includes(pattern));

  keysToDelete.forEach((key: string) => cache.delete(key));
  logger.info("Cache invalidated", {
    pattern,
    deletedKeys: keysToDelete.length,
  });
};
