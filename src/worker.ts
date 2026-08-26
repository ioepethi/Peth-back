// Stream shim MUST be imported before Express to patch require("stream").Transform
import "./common/stream-shim.js";

import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import express from "express";
import { createApp } from "./main.js";
import { initPrisma } from "./database/prisma.js";

// ── Worker environment bindings ──

export interface Env {
  ASSETS: { fetch: typeof fetch };
  DATABASE_URL: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_KEY: string;
  SUPABASE_STORAGE_BUCKET: string;
  JWT_ACCESS_SECRET: string;
  JWT_REFRESH_SECRET: string;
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

// ── Store ASSETS binding globally for Express catch-all ──

let assetsBinding: { fetch: typeof fetch } | null = null;

export function getAssetsBinding() {
  return assetsBinding;
}

// ── Initialize Express app ──

const PORT = 3000;

initPrisma((env as any).DATABASE_URL);
assetsBinding = (env as any).ASSETS;

const app = await createApp();
const server = app.listen(PORT);

// Export httpServerHandler as default — it handles ALL requests via Express
// Express has a catch-all that forwards non-API routes to the ASSETS binding
export default httpServerHandler(server as any);
