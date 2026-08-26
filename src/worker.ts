// Stream shim MUST be imported before Express to patch require("stream").Transform
import "./common/stream-shim.js";

import { env } from "cloudflare:workers";
import { httpServerHandler } from "cloudflare:node";
import express from "express";
import { createApp } from "./main.js";
import { initPrismaFromD1 } from "./database/prisma.js";
import { initR2Storage } from "./storage/index.js";

// ── Worker environment bindings ──

export interface Env {
  DB: any;
  MEDIA_BUCKET?: any;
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
  STORAGE_PUBLIC_BASE_URL: string;
}

// ── Initialize Express app with Worker bindings ──

const PORT = 3000;

// Initialize Prisma with D1 binding
// env from cloudflare:workers gives access to bindings at module load time
initPrismaFromD1(env.DB as any);

// Initialize R2 storage if binding exists (optional — falls back to D1 base64 storage)
if ((env as any).MEDIA_BUCKET) {
  initR2Storage((env as any).MEDIA_BUCKET);
}

// Create the Express app and start listening
// httpServerHandler will bridge Workers requests to this Node.js HTTP server
const app = await createApp();
const server = app.listen(PORT);

// Export the Workers handler that bridges to the Express server
export default httpServerHandler(server as any);
