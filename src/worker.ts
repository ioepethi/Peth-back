// Stream shim MUST be imported before Express to patch require("stream").Transform
import "./common/stream-shim.js";

import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import express from "express";
import { createApp } from "./main.js";
import { initPrisma } from "./database/prisma.js";

// ── Worker environment bindings ──

export interface Env {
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
// env from cloudflare:workers gives access to bindings at module load time
initPrisma((env as any).DATABASE_URL);

// Create the Express app and start listening
// httpServerHandler will bridge Workers requests to this Node.js HTTP server
const app = await createApp();
const server = app.listen(PORT);

// Export the Workers handler that bridges to the Express server
export default httpServerHandler(server as any);
