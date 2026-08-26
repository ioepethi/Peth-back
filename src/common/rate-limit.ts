import type { Request, Response, NextFunction } from "express";

/**
 * Simple rate limiter that doesn't use setInterval.
 * Uses a Map with timestamps that are cleaned up on each request.
 * This is compatible with Cloudflare Workers.
 */

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

export interface RateLimitOptions {
  windowMs: number;
  max: number;
  message: {
    success: boolean;
    error: { code: string; message: string };
  };
}

export function simpleRateLimit(options: RateLimitOptions) {
  const store = new Map<string, RateLimitEntry>();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();

    // Clean up expired entries periodically (every 100 requests)
    if (store.size > 1000) {
      for (const [k, entry] of store) {
        if (entry.resetTime < now) store.delete(k);
      }
    }

    const entry = store.get(key);

    if (!entry || entry.resetTime < now) {
      store.set(key, { count: 1, resetTime: now + options.windowMs });
      return next();
    }

    entry.count++;
    if (entry.count > options.max) {
      res.status(429).json(options.message);
      return;
    }

    next();
  };
}
