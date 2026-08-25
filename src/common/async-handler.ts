import type { AsyncHandler } from "./types.js";

// Wraps an async route handler so rejected promises are forwarded to Express error handling.
export function asyncHandler<T extends AsyncHandler>(fn: T): T {
  return (async (req, res, next) => {
    try {
      return await fn(req, res, next);
    } catch (err) {
      next(err);
    }
  }) as T;
}
