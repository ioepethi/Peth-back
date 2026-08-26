import dotenv from "dotenv";

// Load .env in local dev (no-op on Workers where env comes from bindings)
// Don't override existing env vars (Workers sets them from wrangler.jsonc)
try {
  dotenv.config({ override: false });
} catch {
  // dotenv may not work on Workers — that's fine
}

function required(key: string, fallback = ""): string {
  const val = process.env[key] ?? fallback;
  return val;
}

function requiredInt(key: string, fallback: number): number {
  const val = process.env[key];
  if (!val) return fallback;
  const n = parseInt(val, 10);
  return Number.isNaN(n) ? fallback : n;
}

// Detect if we're running on Cloudflare Workers (not Node.js)
// Workers don't have `process.argv` or have a different `globalThis`
const isCloudflareWorker = typeof (globalThis as any).caches !== "undefined" &&
  typeof process !== "undefined" && (!process.argv || process.argv.length === 0);

export const config = {
  nodeEnv: required("NODE_ENV", "development"),
  isProduction: required("NODE_ENV", "development") === "production" || isCloudflareWorker,
  isDevelopment: required("NODE_ENV", "development") === "development" && !isCloudflareWorker,
  isCloudflareWorker,
  port: requiredInt("PORT", 4000),

  frontendUrl: required("FRONTEND_URL", "http://localhost:3000"),
  corsOrigins: required("FRONTEND_URL", "http://localhost:3000")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  databaseUrl: required("DATABASE_URL", "file:./dev.db"),

  jwt: {
    accessSecret: required("JWT_ACCESS_SECRET", "dev-access-secret-change-me"),
    refreshSecret: required("JWT_REFRESH_SECRET", "dev-refresh-secret-change-me"),
    accessExpires: required("JWT_ACCESS_EXPIRES", "15m"),
    refreshExpires: required("JWT_REFRESH_EXPIRES", "7d"),
  },

  storage: {
    provider: required("STORAGE_PROVIDER", "supabase"),
    localDir: required("STORAGE_LOCAL_DIR", "uploads"),
    bucket: required("STORAGE_BUCKET"),
    region: required("STORAGE_REGION"),
    accessKey: required("STORAGE_ACCESS_KEY"),
    secretKey: required("STORAGE_SECRET_KEY"),
    endpoint: required("STORAGE_ENDPOINT"),
    publicBaseUrl: required("STORAGE_PUBLIC_BASE_URL", ""),
    supabaseUrl: required("SUPABASE_URL"),
    supabaseAnonKey: required("SUPABASE_ANON_KEY"),
    supabaseServiceKey: required("SUPABASE_SERVICE_KEY"),
    supabaseBucket: required("SUPABASE_STORAGE_BUCKET", "peth-media"),
  },

  email: {
    host: required("SMTP_HOST"),
    port: requiredInt("SMTP_PORT", 587),
    user: required("SMTP_USER"),
    password: required("SMTP_PASSWORD"),
    from: required("MAIL_FROM"),
    contactNotifyEmail: required("CONTACT_NOTIFY_EMAIL"),
  },

  rateLimit: {
    windowMs: requiredInt("RATE_LIMIT_WINDOW_MS", 900000),
    max: requiredInt("RATE_LIMIT_MAX", 300),
    loginMax: requiredInt("LOGIN_RATE_LIMIT_MAX", 10),
    contactMax: requiredInt("CONTACT_RATE_LIMIT_MAX", 5),
  },

  upload: {
    maxFileSizeMb: requiredInt("MAX_FILE_SIZE_MB", 25),
  },
} as const;
