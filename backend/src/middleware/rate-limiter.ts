import { Request, Response, NextFunction } from "express";
import { RateLimiterMemory, RateLimiterRedis } from "rate-limiter-flexible";
import { logger } from "../utils/logger";

// In-memory rate limiter for development
const rateLimiterMemory = new RateLimiterMemory({
  points: 100, // Number of requests
  duration: 60, // Per 60 seconds
});

// Stricter limits for authenticated endpoints
const authRateLimiter = new RateLimiterMemory({
  points: 200, // Higher limit for authenticated users
  duration: 60,
});

// Very strict limits for admin endpoints
const adminRateLimiter = new RateLimiterMemory({
  points: 20,
  duration: 60,
});

export const createRateLimiter = (
  type: "public" | "auth" | "admin" = "public"
) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      let limiter;
      switch (type) {
        case "auth":
          limiter = authRateLimiter;
          break;
        case "admin":
          limiter = adminRateLimiter;
          break;
        default:
          limiter = rateLimiterMemory;
      }

      await limiter.consume(req.ip || "unknown");
      next();
    } catch (rejRes: any) {
      const remainingPoints = rejRes?.remainingPoints || 0;
      const msBeforeNext = rejRes?.msBeforeNext || 1000;

      logger.warn("Rate limit exceeded", {
        ip: req.ip,
        path: req.path,
        remainingPoints,
        msBeforeNext,
      });

      res.set("Retry-After", Math.round(msBeforeNext / 1000).toString());
      res.status(429).json({
        error: "Too many requests",
        retryAfter: Math.round(msBeforeNext / 1000),
      });
    }
  };
};

export const publicRateLimit = createRateLimiter("public");
export const authRateLimit = createRateLimiter("auth");
export const adminRateLimit = createRateLimiter("admin");
