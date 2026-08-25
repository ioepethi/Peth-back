import express from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import rateLimit from "express-rate-limit";
import path from "path";
import { fileURLToPath } from "url";
import { config } from "./config/env.js";
import { errorHandler, notFoundHandler } from "./common/error-handler.js";
import { prisma, disconnectPrisma } from "./database/prisma.js";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./config/swagger.js";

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
import servicesAdmin from "./services/services.admin.routes.js";
import skillsAdmin from "./skills/skills.admin.routes.js";
import testimonialsAdmin from "./testimonials/testimonials.admin.routes.js";
import designProcessAdmin from "./design-process/design-process.admin.routes.js";
import tagsAdmin from "./tags/tags.admin.routes.js";
import toolsAdmin from "./tools/tools.admin.routes.js";
import contactAdmin from "./contact/contact.admin.routes.js";
import dashboardRoutes from "./dashboard/dashboard.routes.js";
import auditRoutes from "./audit/audit.routes.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  app.use(express.json({ limit: "10mb" }));
  app.use(express.urlencoded({ extended: true, limit: "10mb" }));
  app.use(cookieParser());

  // ── Logging ──
  app.use(
    morgan(config.isProduction ? "combined" : "dev", {
      skip: (req) => req.url === "/health",
    })
  );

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

  // ── Static files for local storage ──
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

  // ── API documentation (Swagger) ──
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
    customSiteTitle: "Peth Backend API Docs",
  }));
  app.get("/api/docs.json", (_req, res) => {
    res.setHeader("Content-Type", "application/json");
    res.send(swaggerSpec);
  });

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

// ── Server bootstrap ──

async function main(): Promise<void> {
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

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
