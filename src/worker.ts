// Stream shim MUST be imported before Express to patch require("stream").Transform
import "./common/stream-shim.js";

import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import express from "express";
import { createApp } from "./main.js";
import { initPrisma } from "./database/prisma.js";

// ── Worker environment bindings ──

export interface Env {
  // Static assets binding (Cloudflare Workers Assets)
  ASSETS: { fetch: typeof fetch };
  // Database (Supabase PostgreSQL via DATABASE_URL secret)
  DATABASE_URL: string;
  // Supabase Storage
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  SUPABASE_STORAGE_BUCKET: string;
  // JWT
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
  // App config
  NODE_ENV: string;
  FRONTEND_URL: string;
  JWT_ACCESS_EXPIRES: string;
  JWT_REFRESH_EXPIRES: string;
  RATE_LIMIT_WINDOW_MS: string;
  RATE_LIMIT_MAX: string;
  LOGIN_RATE_LIMIT_MAX: string;
  CONTACT_RATE_LIMIT_MAX: string;
  MAX_FILE_SIZE_MB: string;
  STORAGE_PROVIDER: string;
  STORAGE_PUBLIC_BASE_URL: string;
}

// ── Initialize Express app ──

const PORT = 3000;

// Initialize Prisma with the DATABASE_URL from env
initPrisma((env as any).DATABASE_URL);

// Create the Express app and start listening
const app = await createApp();
const server = app.listen(PORT);

// Export the Workers handler
// The assets binding serves static files (frontend) for non-API routes.
// API routes (/api/*, /health, /login, /dashboard) are handled by Express.
// httpServerHandler bridges Workers requests to the Node.js HTTP server.
export default {
  fetch(request: Request, _env: Env): Response | Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    // Routes handled by Express (API + dashboard pages)
    const isApiRoute =
      path.startsWith("/api/") ||
      path === "/health" ||
      path === "/login" ||
      path === "/dashboard";

    if (isApiRoute) {
      // Let httpServerHandler handle it via Express
      return (httpServerHandler(server as any) as any).fetch(request, _env as any);
    }

    // Everything else → serve static assets (frontend)
    return (env as any).ASSETS.fetch(request);
  },
};
