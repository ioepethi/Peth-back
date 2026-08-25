import dotenv from "dotenv";

dotenv.config();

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

export const config = {
  nodeEnv: required("NODE_ENV", "development"),
  isProduction: required("NODE_ENV", "development") === "production",
  isDevelopment: required("NODE_ENV", "development") === "development",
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
    provider: required("STORAGE_PROVIDER", "local"),
    localDir: required("STORAGE_LOCAL_DIR", "uploads"),
    bucket: required("STORAGE_BUCKET"),
    region: required("STORAGE_REGION"),
    accessKey: required("STORAGE_ACCESS_KEY"),
    secretKey: required("STORAGE_SECRET_KEY"),
    endpoint: required("STORAGE_ENDPOINT"),
    publicBaseUrl: required("STORAGE_PUBLIC_BASE_URL", "http://localhost:4000/uploads"),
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
