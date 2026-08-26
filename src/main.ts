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

  // ── Root route — API info landing page ──
  app.get("/", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Peth Backend API</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0a; color: #e0e0e0; min-height: 100vh; padding: 2rem; }
  .container { max-width: 800px; margin: 0 auto; }
  h1 { font-size: 2rem; margin-bottom: 0.5rem; color: #fff; }
  .version { color: #666; font-size: 0.9rem; margin-bottom: 2rem; }
  .status { display: inline-flex; align-items: center; gap: 0.5rem; background: #0d2818; border: 1px solid #1a4d2e; padding: 0.4rem 1rem; border-radius: 999px; font-size: 0.85rem; margin-bottom: 2rem; }
  .dot { width: 8px; height: 8px; border-radius: 50%; background: #22c55e; animation: pulse 2s infinite; }
  @keyframes pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.4; } }
  h2 { font-size: 1.1rem; color: #999; margin: 2rem 0 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 0.5rem; }
  a { display: block; background: #141414; border: 1px solid #222; border-radius: 8px; padding: 0.75rem 1rem; text-decoration: none; color: #7dd3fc; font-family: 'SF Mono', Monaco, monospace; font-size: 0.85rem; transition: all 0.15s; }
  a:hover { background: #1a1a1a; border-color: #333; transform: translateY(-1px); }
  .method { color: #fbbf24; font-weight: 600; margin-right: 0.5rem; }
  .method.post { color: #f87171; }
  .footer { margin-top: 3rem; padding-top: 1.5rem; border-top: 1px solid #222; color: #555; font-size: 0.8rem; }
  .footer a { display: inline; background: none; border: none; padding: 0; color: #7dd3fc; }
  .login-btn { display: inline-block; margin-top: 1.5rem; background: #2563eb; color: #fff; border: none; padding: 0.7rem 1.5rem; border-radius: 8px; text-decoration: none; font-size: 0.9rem; font-weight: 600; transition: background 0.15s; }
  .login-btn:hover { background: #1d4ed8; }
</style>
</head>
<body>
<div class="container">
  <h1>Peth Backend API</h1>
  <div class="version">v1.0.0 — Cloudflare Workers + Supabase</div>
  <div class="status"><span class="dot"></span> Running</div>

  <a href="/login" class="login-btn">Admin Login &rarr;</a>

  <h2>Public Endpoints</h2>
  <div class="grid">
    <a href="/health"><span class="method">GET</span> /health</a>
    <a href="/api/v1/projects"><span class="method">GET</span> /api/v1/projects</a>
    <a href="/api/v1/categories"><span class="method">GET</span> /api/v1/categories</a>
    <a href="/api/v1/services"><span class="method">GET</span> /api/v1/services</a>
    <a href="/api/v1/skills"><span class="method">GET</span> /api/v1/skills</a>
    <a href="/api/v1/testimonials"><span class="method">GET</span> /api/v1/testimonials</a>
    <a href="/api/v1/profile"><span class="method">GET</span> /api/v1/profile</a>
    <a href="/api/v1/settings"><span class="method">GET</span> /api/v1/settings</a>
    <a href="/api/v1/social-links"><span class="method">GET</span> /api/v1/social-links</a>
  </div>

  <h2>Authentication</h2>
  <div class="grid">
    <a><span class="method post">POST</span> /api/v1/auth/login</a>
    <a><span class="method post">POST</span> /api/v1/auth/refresh</a>
    <a><span class="method">GET</span> /api/v1/auth/me</a>
  </div>

  <h2>Contact</h2>
  <div class="grid">
    <a><span class="method post">POST</span> /api/v1/contact</a>
  </div>

  <h2>Admin (requires auth)</h2>
  <div class="grid">
    <a><span class="method">ALL</span> /api/v1/admin/*</a>
  </div>

  <div class="footer">
    <a href="https://github.com/ioepethi/Peth-back">View on GitHub</a>
  </div>
</div>
</body>
</html>`);
  });

  // ── Login page ──
  app.get("/login", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Login — Peth Backend</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0a; color: #e0e0e0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 1rem; }
  .card { background: #141414; border: 1px solid #222; border-radius: 16px; padding: 2.5rem; width: 100%; max-width: 400px; }
  h1 { font-size: 1.5rem; color: #fff; margin-bottom: 0.25rem; }
  .subtitle { color: #666; font-size: 0.85rem; margin-bottom: 2rem; }
  label { display: block; font-size: 0.8rem; color: #999; margin-bottom: 0.4rem; font-weight: 500; }
  input { width: 100%; background: #0a0a0a; border: 1px solid #333; border-radius: 8px; padding: 0.75rem 1rem; color: #fff; font-size: 0.95rem; margin-bottom: 1.25rem; transition: border 0.15s; }
  input:focus { outline: none; border-color: #2563eb; }
  button { width: 100%; background: #2563eb; color: #fff; border: none; border-radius: 8px; padding: 0.8rem; font-size: 0.95rem; font-weight: 600; cursor: pointer; transition: background 0.15s; }
  button:hover { background: #1d4ed8; }
  button:disabled { background: #1e3a5f; cursor: not-allowed; }
  .error { background: #2d0a0a; border: 1px solid #5c1414; color: #f87171; border-radius: 8px; padding: 0.75rem 1rem; font-size: 0.85rem; margin-bottom: 1.25rem; display: none; }
  .success { background: #0d2818; border: 1px solid #1a4d2e; color: #22c55e; border-radius: 8px; padding: 0.75rem 1rem; font-size: 0.85rem; margin-bottom: 1.25rem; display: none; }
  .token-area { display: none; margin-top: 1.5rem; }
  .token-area label { margin-bottom: 0.4rem; }
  textarea { width: 100%; background: #0a0a0a; border: 1px solid #333; border-radius: 8px; padding: 0.75rem; color: #7dd3fc; font-family: 'SF Mono', Monaco, monospace; font-size: 0.75rem; resize: vertical; min-height: 80px; word-break: break-all; }
  .back { display: block; text-align: center; margin-top: 1.5rem; color: #666; text-decoration: none; font-size: 0.85rem; }
  .back:hover { color: #999; }
  .user-info { display: none; background: #0a0a0a; border: 1px solid #222; border-radius: 8px; padding: 1rem; margin-bottom: 1.25rem; }
  .user-info .name { color: #fff; font-weight: 600; font-size: 0.95rem; }
  .user-info .email { color: #999; font-size: 0.8rem; }
  .user-info .role { display: inline-block; margin-top: 0.4rem; background: #1a1a2e; border: 1px solid #2d2d4a; color: #a78bfa; border-radius: 4px; padding: 0.15rem 0.5rem; font-size: 0.7rem; font-weight: 600; }
</style>
</head>
<body>
<div class="card">
  <h1>Admin Login</h1>
  <div class="subtitle">Peth Backend API</div>

  <div class="error" id="error"></div>
  <div class="success" id="success">Login successful!</div>

  <div class="user-info" id="userInfo">
    <div class="name" id="userName"></div>
    <div class="email" id="userEmail"></div>
    <span class="role" id="userRole"></span>
  </div>

  <form id="loginForm">
    <label for="email">Email</label>
    <input type="email" id="email" placeholder="admin@peth-portfolio.local" required autocomplete="email">
    <label for="password">Password</label>
    <input type="password" id="password" placeholder="Password" required autocomplete="current-password">
    <button type="submit" id="submitBtn">Log In</button>
  </form>

  <div class="token-area" id="tokenArea">
    <label>Access Token (copy for API calls)</label>
    <textarea id="token" readonly rows="3"></textarea>
  </div>

  <a href="/" class="back">&larr; Back to API</a>
</div>

<script>
const form = document.getElementById('loginForm');
const errorEl = document.getElementById('error');
const successEl = document.getElementById('success');
const submitBtn = document.getElementById('submitBtn');
const tokenArea = document.getElementById('tokenArea');
const tokenEl = document.getElementById('token');
const userInfo = document.getElementById('userInfo');

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  errorEl.style.display = 'none';
  successEl.style.display = 'none';
  submitBtn.disabled = true;
  submitBtn.textContent = 'Logging in...';

  const email = document.getElementById('email').value;
  const password = document.getElementById('password').value;

  try {
    const res = await fetch('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();

    if (!data.success) {
      throw new Error(data.error?.message || 'Login failed');
    }

    successEl.style.display = 'block';
    tokenEl.value = data.data.accessToken;
    tokenArea.style.display = 'block';
    userInfo.style.display = 'block';
    document.getElementById('userName').textContent = data.data.user.name;
    document.getElementById('userEmail').textContent = data.data.user.email;
    document.getElementById('userRole').textContent = data.data.user.role;
    form.style.display = 'none';

    // Store token in localStorage
    localStorage.setItem('accessToken', data.data.accessToken);
    localStorage.setItem('refreshToken', data.data.refreshToken);
  } catch (err) {
    errorEl.textContent = err.message;
    errorEl.style.display = 'block';
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Log In';
  }
});
</script>
</body>
</html>`);
  });

  // ── Dashboard page ──
  app.get("/dashboard", (_req, res) => {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.send(`<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Dashboard — Peth Backend</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0a0a0a; color: #e0e0e0; }
  .topbar { background: #111; border-bottom: 1px solid #222; padding: 0.75rem 1.5rem; display: flex; align-items: center; justify-content: space-between; position: sticky; top: 0; z-index: 100; }
  .topbar .brand { font-size: 1.1rem; font-weight: 700; color: #fff; }
  .topbar .brand span { color: #2563eb; }
  .topbar nav { display: flex; gap: 0.5rem; align-items: center; }
  .topbar nav a { color: #999; text-decoration: none; font-size: 0.85rem; padding: 0.4rem 0.8rem; border-radius: 6px; transition: all 0.15s; }
  .topbar nav a:hover { background: #1a1a1a; color: #fff; }
  .topbar nav a.active { background: #2563eb; color: #fff; }
  .logout { color: #f87171 !important; }

  .layout { display: flex; min-height: calc(100vh - 53px); }
  .sidebar { width: 220px; background: #0d0d0d; border-right: 1px solid #1a1a1a; padding: 1rem 0; flex-shrink: 0; }
  .sidebar a { display: flex; align-items: center; gap: 0.6rem; padding: 0.7rem 1.25rem; color: #999; text-decoration: none; font-size: 0.88rem; transition: all 0.15s; border-left: 3px solid transparent; }
  .sidebar a:hover { background: #141414; color: #fff; }
  .sidebar a.active { background: #141414; color: #fff; border-left-color: #2563eb; }
  .sidebar a .icon { font-size: 1.1rem; width: 20px; text-align: center; }

  .content { flex: 1; padding: 2rem; overflow-x: auto; }
  .page { display: none; }
  .page.active { display: block; }
  .page h1 { font-size: 1.5rem; color: #fff; margin-bottom: 1.5rem; }

  /* Stats cards */
  .stats { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 1rem; margin-bottom: 2rem; }
  .stat-card { background: #141414; border: 1px solid #222; border-radius: 12px; padding: 1.25rem; }
  .stat-card .label { font-size: 0.75rem; color: #666; text-transform: uppercase; letter-spacing: 0.05em; margin-bottom: 0.4rem; }
  .stat-card .value { font-size: 1.8rem; font-weight: 700; color: #fff; }
  .stat-card .value.green { color: #22c55e; }
  .stat-card .value.blue { color: #3b82f6; }
  .stat-card .value.purple { color: #a78bfa; }
  .stat-card .value.yellow { color: #fbbf24; }

  /* Tables */
  .table-wrap { background: #141414; border: 1px solid #222; border-radius: 12px; overflow: hidden; }
  table { width: 100%; border-collapse: collapse; }
  th { background: #0d0d0d; padding: 0.75rem 1rem; text-align: left; font-size: 0.75rem; color: #666; text-transform: uppercase; letter-spacing: 0.05em; border-bottom: 1px solid #222; }
  td { padding: 0.75rem 1rem; font-size: 0.85rem; border-bottom: 1px solid #1a1a1a; }
  tr:hover td { background: #0f0f0f; }
  td .badge { display: inline-block; padding: 0.15rem 0.5rem; border-radius: 4px; font-size: 0.7rem; font-weight: 600; }
  .badge.published { background: #0d2818; color: #22c55e; }
  .badge.draft { background: #2d2d0a; color: #fbbf24; }
  .badge.featured { background: #1a1a2e; color: #a78bfa; }

  /* Forms */
  .form-group { margin-bottom: 1rem; }
  .form-group label { display: block; font-size: 0.8rem; color: #999; margin-bottom: 0.35rem; font-weight: 500; }
  .form-group input, .form-group textarea, .form-group select { width: 100%; background: #0a0a0a; border: 1px solid #333; border-radius: 8px; padding: 0.6rem 0.8rem; color: #fff; font-size: 0.9rem; font-family: inherit; }
  .form-group input:focus, .form-group textarea:focus, .form-group select:focus { outline: none; border-color: #2563eb; }
  .form-group textarea { min-height: 80px; resize: vertical; }
  .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; }
  .btn { background: #2563eb; color: #fff; border: none; border-radius: 8px; padding: 0.6rem 1.2rem; font-size: 0.85rem; font-weight: 600; cursor: pointer; transition: background 0.15s; }
  .btn:hover { background: #1d4ed8; }
  .btn.danger { background: #dc2626; }
  .btn.danger:hover { background: #b91c1c; }
  .btn.secondary { background: #222; }
  .btn.secondary:hover { background: #333; }
  .btn.small { padding: 0.35rem 0.7rem; font-size: 0.78rem; }

  /* Modal */
  .modal-overlay { display: none; position: fixed; inset: 0; background: rgba(0,0,0,0.7); z-index: 200; align-items: center; justify-content: center; padding: 1rem; }
  .modal-overlay.show { display: flex; }
  .modal { background: #141414; border: 1px solid #222; border-radius: 16px; padding: 1.5rem; width: 100%; max-width: 600px; max-height: 85vh; overflow-y: auto; }
  .modal h2 { font-size: 1.2rem; color: #fff; margin-bottom: 1.25rem; }
  .modal .close { float: right; color: #666; cursor: pointer; font-size: 1.5rem; line-height: 1; }
  .modal .close:hover { color: #fff; }
  .modal-actions { display: flex; gap: 0.5rem; justify-content: flex-end; margin-top: 1.25rem; }

  /* Login gate */
  .login-gate { display: flex; align-items: center; justify-content: center; min-height: 60vh; }
  .login-gate .card { background: #141414; border: 1px solid #222; border-radius: 16px; padding: 2rem; width: 100%; max-width: 360px; }
  .login-gate h2 { color: #fff; margin-bottom: 1.25rem; }
  .login-gate .error { background: #2d0a0a; border: 1px solid #5c1414; color: #f87171; border-radius: 8px; padding: 0.6rem; font-size: 0.85rem; margin-bottom: 1rem; display: none; }

  /* Media grid */
  .media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 0.75rem; }
  .media-item { background: #141414; border: 1px solid #222; border-radius: 8px; overflow: hidden; }
  .media-item img { width: 100%; height: 120px; object-fit: cover; display: block; }
  .media-item .info { padding: 0.5rem; font-size: 0.75rem; color: #999; }
  .media-item .info .name { color: #ddd; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  .empty { color: #555; text-align: center; padding: 3rem; font-size: 0.9rem; }
  .loading { color: #555; text-align: center; padding: 2rem; }
  .actions { display: flex; gap: 0.4rem; }
  .toast { position: fixed; bottom: 1.5rem; right: 1.5rem; background: #141414; border: 1px solid #222; border-radius: 8px; padding: 0.75rem 1.25rem; font-size: 0.85rem; z-index: 300; opacity: 0; transform: translateY(10px); transition: all 0.2s; }
  .toast.show { opacity: 1; transform: translateY(0); }
  .toast.success { border-color: #1a4d2e; color: #22c55e; }
  .toast.error { border-color: #5c1414; color: #f87171; }
</style>
</head>
<body>

<div class="topbar">
  <div class="brand">Peth<span>Dashboard</span></div>
  <nav>
    <a href="/" target="_blank">API</a>
    <a href="/login">Login</a>
    <a href="#" class="logout" id="logoutBtn" style="display:none">Logout</a>
  </nav>
</div>

<div class="layout">
  <div class="sidebar" id="sidebar" style="display:none">
    <a href="#" data-page="overview" class="active"><span class="icon">&#9632;</span> Overview</a>
    <a href="#" data-page="projects"><span class="icon">&#9635;</span> Projects</a>
    <a href="#" data-page="categories"><span class="icon">&#9678;</span> Categories</a>
    <a href="#" data-page="media"><span class="icon">&#9636;</span> Media</a>
    <a href="#" data-page="services"><span class="icon">&#9679;</span> Services</a>
    <a href="#" data-page="skills"><span class="icon">&#9670;</span> Skills</a>
    <a href="#" data-page="testimonials"><span class="icon">&#10070;</span> Testimonials</a>
    <a href="#" data-page="profile"><span class="icon">&#9673;</span> Profile</a>
    <a href="#" data-page="settings"><span class="icon">&#9881;</span> Settings</a>
    <a href="#" data-page="messages"><span class="icon">&#9993;</span> Messages</a>
  </div>

  <div class="content">
    <!-- Login gate -->
    <div class="login-gate" id="loginGate">
      <div class="card">
        <h2>Admin Login Required</h2>
        <div class="error" id="dashError"></div>
        <div class="form-group">
          <label>Email</label>
          <input type="email" id="dashEmail" placeholder="admin@peth-portfolio.local">
        </div>
        <div class="form-group">
          <label>Password</label>
          <input type="password" id="dashPassword" placeholder="Password">
        </div>
        <button class="btn" style="width:100%" id="dashLoginBtn">Log In</button>
      </div>
    </div>

    <!-- Dashboard pages -->
    <div id="dashContent" style="display:none">

      <!-- Overview -->
      <div class="page active" id="page-overview">
        <h1>Overview</h1>
        <div class="stats" id="statsGrid">
          <div class="stat-card"><div class="label">Projects</div><div class="value blue" id="stat-projects">—</div></div>
          <div class="stat-card"><div class="label">Published</div><div class="value green" id="stat-published">—</div></div>
          <div class="stat-card"><div class="label">Featured</div><div class="value purple" id="stat-featured">—</div></div>
          <div class="stat-card"><div class="label">Categories</div><div class="value yellow" id="stat-categories">—</div></div>
          <div class="stat-card"><div class="label">Services</div><div class="value blue" id="stat-services">—</div></div>
          <div class="stat-card"><div class="label">Testimonials</div><div class="value green" id="stat-testimonials">—</div></div>
          <div class="stat-card"><div class="label">Messages</div><div class="value yellow" id="stat-messages">—</div></div>
          <div class="stat-card"><div class="label">Media Files</div><div class="value purple" id="stat-media">—</div></div>
        </div>
      </div>

      <!-- Projects -->
      <div class="page" id="page-projects">
        <h1>Projects <button class="btn small" style="float:right" onclick="openProjectModal()">+ New Project</button></h1>
        <div class="table-wrap"><table><thead><tr><th>Title</th><th>Category</th><th>Year</th><th>Status</th><th>Actions</th></tr></thead><tbody id="projectsBody"></tbody></table></div>
      </div>

      <!-- Categories -->
      <div class="page" id="page-categories">
        <h1>Categories <button class="btn small" style="float:right" onclick="openCategoryModal()">+ New Category</button></h1>
        <div class="table-wrap"><table><thead><tr><th>Name</th><th>Slug</th><th>Projects</th><th>Actions</th></tr></thead><tbody id="categoriesBody"></tbody></table></div>
      </div>

      <!-- Media -->
      <div class="page" id="page-media">
        <h1>Media <button class="btn small" style="float:right" id="uploadBtn">+ Upload</button></h1>
        <input type="file" id="fileInput" multiple accept="image/*,video/*,application/pdf" style="display:none">
        <div class="media-grid" id="mediaGrid"></div>
      </div>

      <!-- Services -->
      <div class="page" id="page-services">
        <h1>Services <button class="btn small" style="float:right" onclick="openServiceModal()">+ New Service</button></h1>
        <div class="table-wrap"><table><thead><tr><th>#</th><th>Title</th><th>Published</th><th>Actions</th></tr></thead><tbody id="servicesBody"></tbody></table></div>
      </div>

      <!-- Skills -->
      <div class="page" id="page-skills">
        <h1>Skills <button class="btn small" style="float:right" onclick="openSkillModal()">+ New Skill</button></h1>
        <div class="table-wrap"><table><thead><tr><th>Name</th><th>Level</th><th>Published</th><th>Actions</th></tr></thead><tbody id="skillsBody"></tbody></table></div>
      </div>

      <!-- Testimonials -->
      <div class="page" id="page-testimonials">
        <h1>Testimonials <button class="btn small" style="float:right" onclick="openTestimonialModal()">+ New Testimonial</button></h1>
        <div class="table-wrap"><table><thead><tr><th>Client</th><th>Company</th><th>Rating</th><th>Actions</th></tr></thead><tbody id="testimonialsBody"></tbody></table></div>
      </div>

      <!-- Profile -->
      <div class="page" id="page-profile">
        <h1>Profile</h1>
        <div style="max-width:600px" id="profileForm"></div>
      </div>

      <!-- Settings -->
      <div class="page" id="page-settings">
        <h1>Settings</h1>
        <div style="max-width:600px" id="settingsForm"></div>
      </div>

      <!-- Messages -->
      <div class="page" id="page-messages">
        <h1>Contact Messages</h1>
        <div class="table-wrap"><table><thead><tr><th>Name</th><th>Email</th><th>Subject</th><th>Status</th><th>Date</th></tr></thead><tbody id="messagesBody"></tbody></table></div>
      </div>

    </div>
  </div>
</div>

<!-- Modal -->
<div class="modal-overlay" id="modalOverlay">
  <div class="modal" id="modalContent"></div>
</div>

<div class="toast" id="toast"></div>

<script>
const API = '/api/v1';
let token = localStorage.getItem('accessToken');
let categories = [];

// ── Auth ──
function getToken() { return token || localStorage.getItem('accessToken'); }
function setToken(t) { token = t; localStorage.setItem('accessToken', t); }

function showLogin() {
  document.getElementById('loginGate').style.display = 'flex';
  document.getElementById('dashContent').style.display = 'none';
  document.getElementById('sidebar').style.display = 'none';
  document.getElementById('logoutBtn').style.display = 'none';
}
function showDashboard() {
  document.getElementById('loginGate').style.display = 'none';
  document.getElementById('dashContent').style.display = 'block';
  document.getElementById('sidebar').style.display = 'block';
  document.getElementById('logoutBtn').style.display = 'inline-block';
  loadOverview();
}

document.getElementById('dashLoginBtn').addEventListener('click', async () => {
  const email = document.getElementById('dashEmail').value;
  const password = document.getElementById('dashPassword').value;
  const errEl = document.getElementById('dashError');
  errEl.style.display = 'none';
  try {
    const res = await fetch(API + '/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error?.message || 'Login failed');
    setToken(data.data.accessToken);
    localStorage.setItem('refreshToken', data.data.refreshToken);
    showDashboard();
  } catch (e) {
    errEl.textContent = e.message;
    errEl.style.display = 'block';
  }
});

document.getElementById('logoutBtn').addEventListener('click', (e) => {
  e.preventDefault();
  token = null;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
  showLogin();
});

// ── API helper ──
async function api(path, opts = {}) {
  const t = getToken();
  if (!t) { showLogin(); throw new Error('Not authenticated'); }
  const res = await fetch(API + path, {
    ...opts,
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + t, ...(opts.headers || {}) },
  });
  if (res.status === 401) { showLogin(); throw new Error('Session expired'); }
  const data = await res.json();
  if (!data.success) throw new Error(data.error?.message || 'API error');
  return data.data;
}

// ── Navigation ──
document.querySelectorAll('.sidebar a').forEach(a => {
  a.addEventListener('click', (e) => {
    e.preventDefault();
    const page = a.dataset.page;
    document.querySelectorAll('.sidebar a').forEach(x => x.classList.remove('active'));
    a.classList.add('active');
    document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-' + page).classList.add('active');
    if (page === 'overview') loadOverview();
    if (page === 'projects') loadProjects();
    if (page === 'categories') loadCategories();
    if (page === 'media') loadMedia();
    if (page === 'services') loadServices();
    if (page === 'skills') loadSkills();
    if (page === 'testimonials') loadTestimonials();
    if (page === 'profile') loadProfile();
    if (page === 'settings') loadSettings();
    if (page === 'messages') loadMessages();
  });
});

// ── Toast ──
function toast(msg, type = 'success') {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.className = 'toast ' + type + ' show';
  setTimeout(() => el.classList.remove('show'), 2500);
}

// ── Modal ──
function openModal(html) {
  document.getElementById('modalContent').innerHTML = html;
  document.getElementById('modalOverlay').classList.add('show');
}
function closeModal() {
  document.getElementById('modalOverlay').classList.remove('show');
}
document.getElementById('modalOverlay').addEventListener('click', (e) => {
  if (e.target === e.currentTarget) closeModal();
});

// ── Overview ──
async function loadOverview() {
  try {
    const [projects, cats, services, testimonials, messages, media] = await Promise.all([
      api('/projects').catch(() => []),
      api('/categories').catch(() => []),
      api('/services').catch(() => []),
      api('/testimonials').catch(() => []),
      api('/admin/contact-messages?page=1&limit=1').catch(() => ({ items: [], total: 0 })),
      api('/admin/media?page=1&limit=1').catch(() => ({ items: [], total: 0 })),
    ]);
    const published = projects.filter(p => p.published).length;
    const featured = projects.filter(p => p.featured).length;
    document.getElementById('stat-projects').textContent = projects.length;
    document.getElementById('stat-published').textContent = published;
    document.getElementById('stat-featured').textContent = featured;
    document.getElementById('stat-categories').textContent = cats.length;
    document.getElementById('stat-services').textContent = services.length;
    document.getElementById('stat-testimonials').textContent = testimonials.length;
    document.getElementById('stat-messages').textContent = messages.total || 0;
    document.getElementById('stat-media').textContent = media.total || 0;
  } catch (e) { toast(e.message, 'error'); }
}

// ── Projects ──
async function loadProjects() {
  try {
    const data = await api('/projects');
    const tbody = document.getElementById('projectsBody');
    if (!data.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty">No projects yet</td></tr>'; return; }
    tbody.innerHTML = data.map(p => '<tr>' +
      '<td>' + escapeHtml(p.title) + '</td>' +
      '<td>' + escapeHtml(p.category?.name || '—') + '</td>' +
      '<td>' + escapeHtml(p.year || '—') + '</td>' +
      '<td>' + (p.published ? '<span class="badge published">Published</span>' : '<span class="badge draft">Draft</span>') + (p.featured ? ' <span class="badge featured">Featured</span>' : '') + '</td>' +
      '<td class="actions"><button class="btn small secondary" onclick="editProject(\\''+p.id+'\\')">Edit</button><button class="btn small danger" onclick="deleteProject(\\''+p.id+'\\')">Delete</button></td>' +
      '</tr>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

function openProjectModal() {
  const catOpts = categories.map(c => '<option value="'+c.id+'">'+escapeHtml(c.name)+'</option>').join('');
  openModal('<span class="close" onclick="closeModal()">&times;</span><h2>New Project</h2>' +
    '<div class="form-group"><label>Title</label><input id="p_title" placeholder="Project title"></div>' +
    '<div class="form-row"><div class="form-group"><label>Category</label><select id="p_cat"><option value="">None</option>'+catOpts+'</select></div>' +
    '<div class="form-group"><label>Year</label><input id="p_year" placeholder="2025"></div></div>' +
    '<div class="form-group"><label>Short Description</label><textarea id="p_desc" placeholder="Brief description"></textarea></div>' +
    '<div class="form-row"><div class="form-group"><label>Client</label><input id="p_client" placeholder="Client name"></div>' +
    '<div class="form-group"><label>Role</label><input id="p_role" placeholder="Graphic Design"></div></div>' +
    '<div class="form-row"><div class="form-group"><label>Featured</label><select id="p_featured"><option value="false">No</option><option value="true">Yes</option></select></div>' +
    '<div class="form-group"><label>Published</label><select id="p_published"><option value="true">Yes</option><option value="false">No</option></select></div></div>' +
    '<div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Cancel</button><button class="btn" onclick="createProject()">Create</button></div>');
}

async function createProject() {
  try {
    await api('/admin/projects', { method: 'POST', body: JSON.stringify({
      title: document.getElementById('p_title').value,
      categoryId: document.getElementById('p_cat').value || null,
      year: document.getElementById('p_year').value || null,
      shortDescription: document.getElementById('p_desc').value || null,
      client: document.getElementById('p_client').value || null,
      role: document.getElementById('p_role').value || null,
      featured: document.getElementById('p_featured').value === 'true',
      published: document.getElementById('p_published').value === 'true',
    })});
    closeModal(); toast('Project created'); loadProjects();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteProject(id) {
  if (!confirm('Delete this project?')) return;
  try { await api('/admin/projects/'+id, { method: 'DELETE' }); toast('Project deleted'); loadProjects(); }
  catch (e) { toast(e.message, 'error'); }
}

// ── Categories ──
async function loadCategories() {
  try {
    const data = await api('/categories');
    categories = data;
    const tbody = document.getElementById('categoriesBody');
    if (!data.length) { tbody.innerHTML = '<tr><td colspan="4" class="empty">No categories yet</td></tr>'; return; }
    tbody.innerHTML = data.map(c => '<tr>' +
      '<td>' + escapeHtml(c.name) + '</td>' +
      '<td>' + escapeHtml(c.slug) + '</td>' +
      '<td>' + (c._count?.projects || '—') + '</td>' +
      '<td class="actions"><button class="btn small danger" onclick="deleteCategory(\\''+c.id+'\\')">Delete</button></td>' +
      '</tr>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

function openCategoryModal() {
  openModal('<span class="close" onclick="closeModal()">&times;</span><h2>New Category</h2>' +
    '<div class="form-group"><label>Name</label><input id="c_name" placeholder="Category name"></div>' +
    '<div class="form-group"><label>Description</label><textarea id="c_desc" placeholder="Optional description"></textarea></div>' +
    '<div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Cancel</button><button class="btn" onclick="createCategory()">Create</button></div>');
}

async function createCategory() {
  try {
    await api('/admin/categories', { method: 'POST', body: JSON.stringify({
      name: document.getElementById('c_name').value,
      description: document.getElementById('c_desc').value || null,
    })});
    closeModal(); toast('Category created'); loadCategories();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteCategory(id) {
  if (!confirm('Delete this category?')) return;
  try { await api('/admin/categories/'+id, { method: 'DELETE' }); toast('Category deleted'); loadCategories(); }
  catch (e) { toast(e.message, 'error'); }
}

// ── Media ──
async function loadMedia() {
  try {
    const data = await api('/admin/media?page=1&limit=50');
    const items = data.items || data;
    const grid = document.getElementById('mediaGrid');
    if (!items.length) { grid.innerHTML = '<div class="empty">No media uploaded yet</div>'; return; }
    grid.innerHTML = items.map(m => '<div class="media-item">' +
      (m.url && m.type === 'IMAGE' ? '<img src="'+m.url+'" loading="lazy">' : '<div style="height:120px;display:flex;align-items:center;justify-content:center;color:#555">'+escapeHtml(m.type)+'</div>') +
      '<div class="info"><div class="name">'+escapeHtml(m.originalFilename)+'</div><div>'+Math.round(m.fileSize/1024)+'KB</div></div>' +
      '</div>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

document.getElementById('uploadBtn').addEventListener('click', () => document.getElementById('fileInput').click());
document.getElementById('fileInput').addEventListener('change', async (e) => {
  const files = e.target.files;
  if (!files.length) return;
  const formData = new FormData();
  for (const f of files) formData.append('files', f);
  try {
    toast('Uploading...');
    const res = await fetch(API + '/admin/media/upload', {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + getToken() },
      body: formData,
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error?.message || 'Upload failed');
    toast(files.length + ' file(s) uploaded');
    loadMedia();
  } catch (e) { toast(e.message, 'error'); }
  e.target.value = '';
});

// ── Services ──
async function loadServices() {
  try {
    const data = await api('/services');
    const tbody = document.getElementById('servicesBody');
    if (!data.length) { tbody.innerHTML = '<tr><td colspan="4" class="empty">No services yet</td></tr>'; return; }
    tbody.innerHTML = data.map(s => '<tr>' +
      '<td>'+escapeHtml(s.number)+'</td><td>'+escapeHtml(s.title)+'</td>' +
      '<td>'+(s.published ? '<span class="badge published">Yes</span>' : '<span class="badge draft">No</span>')+'</td>' +
      '<td class="actions"><button class="btn small danger" onclick="deleteService(\\''+s.id+'\\')">Delete</button></td></tr>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

function openServiceModal() {
  openModal('<span class="close" onclick="closeModal()">&times;</span><h2>New Service</h2>' +
    '<div class="form-row"><div class="form-group"><label>Number</label><input id="s_num" placeholder="01"></div>' +
    '<div class="form-group"><label>Title</label><input id="s_title" placeholder="Service title"></div></div>' +
    '<div class="form-group"><label>Description</label><textarea id="s_desc" placeholder="Service description"></textarea></div>' +
    '<div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Cancel</button><button class="btn" onclick="createService()">Create</button></div>');
}

async function createService() {
  try {
    await api('/admin/services', { method: 'POST', body: JSON.stringify({
      number: document.getElementById('s_num').value || '01',
      title: document.getElementById('s_title').value,
      description: document.getElementById('s_desc').value || '',
    })});
    closeModal(); toast('Service created'); loadServices();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteService(id) {
  if (!confirm('Delete this service?')) return;
  try { await api('/admin/services/'+id, { method: 'DELETE' }); toast('Service deleted'); loadServices(); }
  catch (e) { toast(e.message, 'error'); }
}

// ── Skills ──
async function loadSkills() {
  try {
    const data = await api('/skills');
    const tbody = document.getElementById('skillsBody');
    if (!data.length) { tbody.innerHTML = '<tr><td colspan="4" class="empty">No skills yet</td></tr>'; return; }
    tbody.innerHTML = data.map(s => '<tr>' +
      '<td>'+escapeHtml(s.name)+'</td><td>'+(s.level ? s.level+'%' : '—')+'</td>' +
      '<td>'+(s.published ? '<span class="badge published">Yes</span>' : '<span class="badge draft">No</span>')+'</td>' +
      '<td class="actions"><button class="btn small danger" onclick="deleteSkill(\\''+s.id+'\\')">Delete</button></td></tr>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

function openSkillModal() {
  openModal('<span class="close" onclick="closeModal()">&times;</span><h2>New Skill</h2>' +
    '<div class="form-group"><label>Name</label><input id="sk_name" placeholder="Photoshop"></div>' +
    '<div class="form-row"><div class="form-group"><label>Level (0-100)</label><input id="sk_level" type="number" min="0" max="100" placeholder="90"></div>' +
    '<div class="form-group"><label>Years Experience</label><input id="sk_years" type="number" placeholder="5"></div></div>' +
    '<div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Cancel</button><button class="btn" onclick="createSkill()">Create</button></div>');
}

async function createSkill() {
  try {
    await api('/admin/skills', { method: 'POST', body: JSON.stringify({
      name: document.getElementById('sk_name').value,
      level: parseInt(document.getElementById('sk_level').value) || null,
      yearsExperience: parseInt(document.getElementById('sk_years').value) || null,
    })});
    closeModal(); toast('Skill created'); loadSkills();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteSkill(id) {
  if (!confirm('Delete this skill?')) return;
  try { await api('/admin/skills/'+id, { method: 'DELETE' }); toast('Skill deleted'); loadSkills(); }
  catch (e) { toast(e.message, 'error'); }
}

// ── Testimonials ──
async function loadTestimonials() {
  try {
    const data = await api('/testimonials');
    const tbody = document.getElementById('testimonialsBody');
    if (!data.length) { tbody.innerHTML = '<tr><td colspan="4" class="empty">No testimonials yet</td></tr>'; return; }
    tbody.innerHTML = data.map(t => '<tr>' +
      '<td>'+escapeHtml(t.clientName)+'</td><td>'+escapeHtml(t.company || '—')+'</td>' +
      '<td>'+t.rating+'/5</td>' +
      '<td class="actions"><button class="btn small danger" onclick="deleteTestimonial(\\''+t.id+'\\')">Delete</button></td></tr>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

function openTestimonialModal() {
  openModal('<span class="close" onclick="closeModal()">&times;</span><h2>New Testimonial</h2>' +
    '<div class="form-row"><div class="form-group"><label>Client Name</label><input id="t_name" placeholder="John Doe"></div>' +
    '<div class="form-group"><label>Company</label><input id="t_company" placeholder="Acme Inc"></div></div>' +
    '<div class="form-group"><label>Position</label><input id="t_position" placeholder="Creative Director"></div>' +
    '<div class="form-group"><label>Testimonial</label><textarea id="t_text" placeholder="Working with..."></textarea></div>' +
    '<div class="form-group"><label>Rating (1-5)</label><input id="t_rating" type="number" min="1" max="5" value="5"></div>' +
    '<div class="modal-actions"><button class="btn secondary" onclick="closeModal()">Cancel</button><button class="btn" onclick="createTestimonial()">Create</button></div>');
}

async function createTestimonial() {
  try {
    await api('/admin/testimonials', { method: 'POST', body: JSON.stringify({
      clientName: document.getElementById('t_name').value,
      company: document.getElementById('t_company').value || null,
      position: document.getElementById('t_position').value || null,
      testimonial: document.getElementById('t_text').value || '',
      rating: parseInt(document.getElementById('t_rating').value) || 5,
    })});
    closeModal(); toast('Testimonial created'); loadTestimonials();
  } catch (e) { toast(e.message, 'error'); }
}

async function deleteTestimonial(id) {
  if (!confirm('Delete this testimonial?')) return;
  try { await api('/admin/testimonials/'+id, { method: 'DELETE' }); toast('Testimonial deleted'); loadTestimonials(); }
  catch (e) { toast(e.message, 'error'); }
}

// ── Profile ──
async function loadProfile() {
  try {
    const data = await api('/profile');
    const f = document.getElementById('profileForm');
    const fields = ['name','shortName','role','secondaryRole','bio','shortBio','email','phone','location','tagline','yearsExperience','projectCount','availabilityStatus'];
    f.innerHTML = fields.map(k => '<div class="form-group"><label>'+k+'</label><input id="prof_'+k+'" value="'+escapeHtml(data[k] ?? '')+'"></div>').join('') +
      '<button class="btn" onclick="saveProfile()">Save Profile</button>';
  } catch (e) { toast(e.message, 'error'); }
}

async function saveProfile() {
  try {
    const fields = ['name','shortName','role','secondaryRole','bio','shortBio','email','phone','location','tagline','yearsExperience','projectCount','availabilityStatus'];
    const body = {};
    fields.forEach(k => body[k] = document.getElementById('prof_'+k).value);
    await api('/admin/profile', { method: 'PUT', body: JSON.stringify(body) });
    toast('Profile saved');
  } catch (e) { toast(e.message, 'error'); }
}

// ── Settings ──
async function loadSettings() {
  try {
    const data = await api('/settings');
    const f = document.getElementById('settingsForm');
    const fields = ['siteTitle','siteDescription','defaultSeoTitle','defaultSeoDescription','contactEmail','contactPhone','contactLocation','footerText','copyrightText','googleAnalyticsId'];
    f.innerHTML = fields.map(k => '<div class="form-group"><label>'+k+'</label><input id="set_'+k+'" value="'+escapeHtml(data[k] ?? '')+'"></div>').join('') +
      '<button class="btn" onclick="saveSettings()">Save Settings</button>';
  } catch (e) { toast(e.message, 'error'); }
}

async function saveSettings() {
  try {
    const fields = ['siteTitle','siteDescription','defaultSeoTitle','defaultSeoDescription','contactEmail','contactPhone','contactLocation','footerText','copyrightText','googleAnalyticsId'];
    const body = {};
    fields.forEach(k => body[k] = document.getElementById('set_'+k).value);
    await api('/admin/settings', { method: 'PUT', body: JSON.stringify(body) });
    toast('Settings saved');
  } catch (e) { toast(e.message, 'error'); }
}

// ── Messages ──
async function loadMessages() {
  try {
    const data = await api('/admin/contact-messages?page=1&limit=50');
    const items = data.items || [];
    const tbody = document.getElementById('messagesBody');
    if (!items.length) { tbody.innerHTML = '<tr><td colspan="5" class="empty">No messages yet</td></tr>'; return; }
    tbody.innerHTML = items.map(m => '<tr>' +
      '<td>'+escapeHtml(m.name)+'</td><td>'+escapeHtml(m.email)+'</td>' +
      '<td>'+escapeHtml(m.subject || '—')+'</td>' +
      '<td><span class="badge '+(m.status==='NEW'?'draft':'published')+'">'+m.status+'</span></td>' +
      '<td>'+new Date(m.createdAt).toLocaleDateString()+'</td></tr>').join('');
  } catch (e) { toast(e.message, 'error'); }
}

// ── Helpers ──
function escapeHtml(s) { if (s == null) return ''; return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }

// ── Init ──
if (getToken()) showDashboard(); else showLogin();
</script>
</body>
</html>`);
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

  // ── Serve static frontend assets for non-API routes ──
  // On Cloudflare Workers, the ASSETS binding serves the Next.js static export.
  // In local Node.js dev, this is skipped (no ASSETS binding).
  app.use(async (req, res, next) => {
    // Skip API routes and dashboard pages — those are handled by Express
    if (req.path.startsWith("/api/") || req.path === "/health" || req.path === "/login" || req.path === "/dashboard") {
      return next();
    }

    // Try to serve from the ASSETS binding (Workers)
    const { getAssetsBinding } = await import("./worker.js");
    const assets = getAssetsBinding();
    if (!assets) {
      return next(); // No assets binding in local dev — fall through to 404
    }

    try {
      // Build a Web Request from the Express request
      const url = new URL(req.originalUrl || req.url, `http://${req.headers.host || "localhost"}`);
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (value) headers.set(key, Array.isArray(value) ? value.join(",") : value);
      }
      const assetRequest = new Request(url.toString(), {
        method: req.method,
        headers,
      });

      const assetResponse = await assets.fetch(assetRequest);

      // If the asset exists, stream it back to Express
      if (assetResponse.status === 200 || assetResponse.status === 304) {
        // Copy headers
        assetResponse.headers.forEach((value, key) => {
          res.setHeader(key, value);
        });
        res.status(assetResponse.status);
        const body = await assetResponse.arrayBuffer();
        return res.send(Buffer.from(body));
      }

      // If asset not found, return the 404 HTML page from assets (SPA mode)
      if (assetResponse.status === 404) {
        const body = await assetResponse.arrayBuffer();
        if (body.byteLength > 0) {
          res.status(404);
          assetResponse.headers.forEach((value, key) => {
            res.setHeader(key, value);
          });
          return res.send(Buffer.from(body));
        }
      }

      // Fall through to Express 404 handler
      next();
    } catch (err) {
      console.error("[ASSETS] Error serving static file:", err);
      next();
    }
  });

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
