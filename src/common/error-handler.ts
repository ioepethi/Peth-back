import type { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError, ErrorCode } from "./errors.js";
import { config } from "../config/env.js";

// ── Centralized error handler ──

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction
): void {
  // Log the error internally
  if (err instanceof AppError && err.isOperational) {
    if (err.statusCode >= 500) {
      console.error("[ERROR]", err);
    } else {
      console.warn("[WARN]", err.code, err.message);
    }
  } else {
    console.error("[FATAL]", err);
  }

  // Zod validation errors
  if (err instanceof ZodError) {
    const fields: Record<string, string> = {};
    for (const issue of err.issues) {
      const key = issue.path.join(".") || "_";
      fields[key] = issue.message;
    }
    res.status(400).json({
      success: false,
      error: {
        code: ErrorCode.VALIDATION_ERROR,
        message: "Invalid request data",
        fields,
      },
    });
    return;
  }

  // App errors
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.fields ? { fields: err.fields } : {}),
      },
    });
    return;
  }

  // Multer errors
  if (isMulterError(err)) {
    const message = (err as { message?: string }).message ?? "File upload error";
    const code =
      message === "File too large"
        ? ErrorCode.FILE_TOO_LARGE
        : ErrorCode.INVALID_FILE_TYPE;
    const status = code === ErrorCode.FILE_TOO_LARGE ? 413 : 400;
    res.status(status).json({
      success: false,
      error: { code, message },
    });
    return;
  }

  // Unknown errors — never expose stack traces in production
  res.status(500).json({
    success: false,
    error: {
      code: ErrorCode.INTERNAL_SERVER_ERROR,
      message: config.isProduction
        ? "An unexpected error occurred"
        : (err as Error)?.message ?? "Unknown error",
    },
  });
}

function isMulterError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { code?: string }).code?.startsWith("LIMIT_") === true
  );
}

// ── 404 handler for unmatched routes ──

export function notFoundHandler(req: Request, res: Response): void {
  res.status(404).json({
    success: false,
    error: {
      code: ErrorCode.NOT_FOUND,
      message: `Route not found: ${req.method} ${req.originalUrl}`,
    },
  });
}
