import type { Request, Response, NextFunction } from "express";

/**
 * Workers-compatible body parser.
 *
 * Express's built-in express.json() uses body-parser which depends on
 * raw-body → iconv-lite → Node.js streams. These don't fully work on
 * Cloudflare Workers even with nodejs_compat.
 *
 * This middleware checks if the body was already pre-parsed by the Worker
 * entry point (stored in req._rawBody). If so, it parses it directly.
 * Otherwise, it falls back to express.json() for local Node.js dev.
 */

export function workersJsonParser() {
  return async (req: Request, _res: Response, next: NextFunction) => {
    // If body is already parsed (by Worker or by express.json()), skip
    if (req.body !== undefined) {
      return next();
    }

    // Check if the Worker pre-parsed the body as a string
    const rawBody = (req as any)._rawBody as string | undefined;
    const contentType = req.get("content-type") || "";

    if (rawBody && contentType.includes("application/json")) {
      try {
        req.body = JSON.parse(rawBody);
      } catch {
        req.body = {};
      }
      return next();
    }

    if (rawBody && contentType.includes("application/x-www-form-urlencoded")) {
      try {
        const params = new URLSearchParams(rawBody);
        const body: Record<string, string> = {};
        for (const [key, value] of params.entries()) {
          body[key] = value;
        }
        req.body = body;
      } catch {
        req.body = {};
      }
      return next();
    }

    // No pre-parsed body — skip (body will be undefined for GET/DELETE)
    next();
  };
}
