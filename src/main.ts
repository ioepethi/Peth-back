import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { simpleRateLimit as rateLimit } from "./common/rate-limit.js";
import path from "path";
import { fileURLToPath } from "url";
import { config } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./common/error-handler.js";
import { prisma, disconnectPrisma } from "./database/prisma.js";

// Swagger UI only loaded in development (uses __dirname, not available on Workers)
let swaggerUi: any = null;
let swaggerSpec: any = null;
if (config.isDevelopment) {
  try {
    swaggerUi = (await import("swagger-ui-express")).default;
    swaggerSpec = (await import("./config/swagger.js")).swaggerSpec;
  } catch {
    // Swagger not available
  }
}

// Public routes
import authRoutes from "./auth/auth.routes.js";
import profilePublic from "./profile/profile.routes.js";
import socialLinksPublic from "./social-links/social-links.routes.js";
import settingsPublic from "./settings/settings.routes.js";
import categoriesPublic from "./categories/categories.routes.js";
import projectsPublic from "./projects/projects.routes.js";
import servicesPublic from "./services/services.routes.js";
import skillsPublic from "./skills/skills.routes.js";
import testimonialsPublic from "./testimonials/testimonials.routes.js";
import designProcessPublic from "./design-process/design-process.routes.js";
import tagsPublic from "./tags/tags.routes.js";
import toolsPublic from "./tools/tools.routes.js";
import contactPublic from "./contact/contact.routes.js";

// Admin routes
import profileAdmin from "./profile/profile.admin.routes.js";
import socialLinksAdmin from "./social-links/social-links.admin.routes.js";
import settingsAdmin from "./settings/settings.admin.routes.js";
import categoriesAdmin from "./categories/categories.admin.routes.js";
import projectsAdmin from "./projects/projects.admin.routes.js";
import mediaAdmin from "./media/media.admin.routes.js";
import mediaPublic from "./media/media.routes.js";
import servicesAdmin from "./services/services.admin.routes.js";
import skillsAdmin from "./skills/skills.admin.routes.js";
import testimonialsAdmin from "./testimonials/testimonials.admin.routes.js";
import designProcessAdmin from "./design-process/design-process.admin.routes.js";
import tagsAdmin from "./tags/tags.admin.routes.js";
import toolsAdmin from "./tools/tools.admin.routes.js";
import contactAdmin from "./contact/contact.admin.routes.js";
import dashboardRoutes from "./dashboard/dashboard.routes.js";
import auditRoutes from "./audit/audit.routes.js";

// __dirname fallback for Workers (used only in dev for static files)
let __dirname = ".";
try {
  const __filename = fileURLToPath(import.meta.url);
  __dirname = path.dirname(__filename);
} catch {
  // Workers: import.meta.url may not be a file:// URL
}

export async function createApp(): Promise<express.Application> {
  const app = express();

  // ── Security middleware ──
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    })
  );

  // ── CORS ──
  app.use(
    cors({
      origin: config.corsOrigins,
      credentials: true,
      methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    })
  );

  // ── Body parsing ──
  // httpServerHandler provides a real Node.js HTTP server, so express.json() works
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(cookieParser());

  // ── Logging ──
  // Custom logger (morgan uses `new Function()` which is disallowed on Workers)
  app.use((req, res, next) => {
    if (req.url === "/health") return next();
    const start = Date.now();
    res.on("finish", () => {
      const duration = Date.now() - start;
      console.log(`${req.method} ${req.url} ${res.statusCode} ${duration}ms`);
    });
    next();
  });

  // ── Global rate limiter ──
  const globalLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.max,
    message: {
      success: false,
      error: { code: "RATE_LIMITED", message: "Too many requests" },
    },
  });
  app.use("/api", globalLimiter);

  // ── Static files for local storage (Node.js dev only) ──
  if (config.isDevelopment) {
    try {
      const uploadsDir = path.resolve(__dirname, "../", config.storage.localDir);
      app.use(
        `/${config.storage.localDir}`,
        express.static(uploadsDir, {
          maxAge: "1y",
          setHeaders: (res) => {
            res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
          },
        })
      );
    } catch {
      // Static file serving not available (Workers)
    }
  }

  // ── Health check ──
  app.get("/health", async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      res.json({
        status: "ok",
        database: "connected",
        timestamp: new Date().toISOString(),
      });
    } catch {
      res.status(503).json({
        status: "error",
        database: "disconnected",
        timestamp: new Date().toISOString(),
      });
    }
  });

  // ── API documentation (Swagger) — dev only, not available on Workers ──
  if (swaggerUi && swaggerSpec) {
    app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
      customSiteTitle: "Peth Backend API Docs",
    }));
    app.get("/api/docs.json", (_req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.send(swaggerSpec);
    });
  }

  // ── API v1 routes ──
  const v1 = express.Router();

  // Public routes
  v1.use("/auth", authRoutes);
  v1.use("/profile", profilePublic);
  v1.use("/social-links", socialLinksPublic);
  v1.use("/settings", settingsPublic);
  v1.use("/categories", categoriesPublic);
  v1.use("/projects", projectsPublic);
  v1.use("/services", servicesPublic);
  v1.use("/skills", skillsPublic);
  v1.use("/testimonials", testimonialsPublic);
  v1.use("/design-process", designProcessPublic);
  v1.use("/tags", tagsPublic);
  v1.use("/tools", toolsPublic);
  v1.use("/contact", contactPublic);
  v1.use("/media", mediaPublic);

  // Admin routes (all under /api/v1/admin/*)
  const admin = express.Router();
  admin.use("/profile", profileAdmin);
  admin.use("/social-links", socialLinksAdmin);
  admin.use("/settings", settingsAdmin);
  admin.use("/categories", categoriesAdmin);
  admin.use("/projects", projectsAdmin);
  admin.use("/media", mediaAdmin);
  admin.use("/services", servicesAdmin);
  admin.use("/skills", skillsAdmin);
  admin.use("/testimonials", testimonialsAdmin);
  admin.use("/design-process", designProcessAdmin);
  admin.use("/tags", tagsAdmin);
  admin.use("/tools", toolsAdmin);
  admin.use("/contact-messages", contactAdmin);
  admin.use("/dashboard", dashboardRoutes);
  admin.use("/audit", auditRoutes);

  v1.use("/admin", admin);

  app.use("/api/v1", v1);

  // ── 404 + error handling ──
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

// ── Server bootstrap (Node.js only — not used on Cloudflare Workers) ──
// The Worker entry point is src/worker.ts, which calls createApp() directly.
// This main() function only runs when executing directly with `npm run dev`.

async function main(): Promise<void> {
  // For local dev, initialize Prisma with SQLite
  const { initPrismaLocal } = await import("./database/prisma.js");
  initPrismaLocal(config.databaseUrl);

  const app = await createApp();

  const server = app.listen(config.port, () => {
    console.log(`\n  Peth Backend running on http://localhost:${config.port}`);
    console.log(`  API base: http://localhost:${config.port}/api/v1`);
    console.log(`  Health:   http://localhost:${config.port}/health`);
    console.log(`  Environment: ${config.nodeEnv}\n`);
  });

  // ── Graceful shutdown ──
  const shutdown = async (signal: string) => {
    console.log(`\n  ${signal} received — shutting down gracefully...`);
    server.close(async () => {
      await disconnectPrisma();
      console.log("  Server closed.");
      process.exit(0);
    });

    // Force exit after 10s
    setTimeout(() => {
      console.error("  Forcing exit after timeout.");
      process.exit(1);
    }, 10000);
  };

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

// Only run main() when this file is the direct entry point (npm run dev / npm start).
// When imported by the Worker (src/worker.ts), createApp() is called from the fetch handler.
// We detect this by checking if import.meta.url matches the entry point.
const isDirectEntry = (() => {
  try {
    const entry = process.argv[1];
    return entry && (entry.endsWith("main.ts") || entry.endsWith("main.js") || entry.endsWith("dist/main.js"));
  } catch {
    return false;
  }
})();

if (isDirectEntry) {
  main().catch((err) => {
    console.error("Failed to start server:", err);
    process.exit(1);
  });
}
