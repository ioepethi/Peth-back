import { Router } from "express";
import { z } from "zod";
import { simpleRateLimit as rateLimit } from "../common/rate-limit.js";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { BadRequestError } from "../common/errors.js";
import { config } from "../config/env.js";
import { authGuard } from "./guards.js";
import {
  login,
  logout,
  refreshTokens,
  getCurrentUser,
  changePassword,
} from "./auth.service.js";
import { logAudit } from "../audit/audit.service.js";

// Lazy router factory — rate limiters use setInterval which can't run at module load on Workers
let _router: Router | null = null;

function createRouter(): Router {
  const router = Router();

  // ── Rate limiter for login ──
  const loginLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.loginMax,
    message: {
      success: false,
      error: { code: "RATE_LIMITED", message: "Too many login attempts" },
    },
  });

  // ── Schemas ──

  const loginSchema = z.object({
    email: z.string().email(),
    password: z.string().min(1),
  });

  const refreshSchema = z.object({
    refreshToken: z.string().min(1),
  });

  const changePasswordSchema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(8),
  });

  // ── Routes ──

  /**
   * @openapi
   * /auth/login:
   *   post:
   *     tags: [Auth]
   *     summary: Admin login
   *     description: Authenticate with email and password to receive access and refresh tokens.
   *     requestBody:
   *       required: true
   *       content:
   *         application/json:
   *           schema:
   *             type: object
   *             required: [email, password]
   *             properties:
   *               email: { type: string, format: email, example: admin@peth-portfolio.local }
   *               password: { type: string, example: ChangeMe123! }
   *     responses:
   *       200:
   *         description: Login successful
   *         content:
   *           application/json:
   *             schema:
   *               type: object
   *               properties:
   *                 success: { type: boolean }
   *                 data:
   *                   type: object
   *                   properties:
   *                     user: { type: object }
   *                     accessToken: { type: string }
   *                     refreshToken: { type: string }
   *       401: { description: Invalid credentials }
   *       429: { description: Too many login attempts }
   */
  router.post(
    "/login",
    loginLimiter,
    asyncHandler(async (req, res) => {
      const body = loginSchema.parse(req.body);
      const result = await login(body.email, body.password);
      await logAudit(req, "LOGIN", "User", result.user.id);
      return success(res, result, "Login successful");
    })
  );

  router.post(
    "/logout",
    asyncHandler(async (req, res) => {
      const refreshToken = req.body?.refreshToken;
      await logout(refreshToken);
      if (req.user) {
        await logAudit(req, "LOGOUT", "User", req.user.id);
      }
      return success(res, null, "Logout successful");
    })
  );

  router.post(
    "/refresh",
    asyncHandler(async (req, res) => {
      const body = refreshSchema.parse(req.body);
      const result = await refreshTokens(body.refreshToken);
      return success(res, result, "Token refreshed");
    })
  );

  router.get(
    "/me",
    authGuard,
    asyncHandler(async (req, res) => {
      const user = await getCurrentUser(req.user!.id);
      return success(res, user, "Current user");
    })
  );

  router.post(
    "/change-password",
    authGuard,
    asyncHandler(async (req, res) => {
      const body = changePasswordSchema.parse(req.body);
      if (body.newPassword === body.currentPassword) {
        throw new BadRequestError("New password must differ from current password");
      }
      await changePassword(req.user!.id, body.currentPassword, body.newPassword);
      await logAudit(req, "CHANGE_PASSWORD", "User", req.user!.id);
      return success(res, null, "Password changed successfully");
    })
  );

  return router;
}

// Export a lazy callable router that creates the real router on first use.
// Must be callable (function) so Express's router.use() accepts it.
function lazyRouter(): Router {
  if (!_router) _router = createRouter();
  return _router;
}

// Make it also work as a Router-like object (Express checks typeof === 'function')
const routerProxy = new Proxy(lazyRouter as any, {
  get(_target, prop, receiver) {
    if (!_router) _router = createRouter();
    const value = Reflect.get(_router as any, prop, receiver);
    return typeof value === "function" ? value.bind(_router) : value;
  },
  apply(_target, _thisArg, args) {
    if (!_router) _router = createRouter();
    return (_router as any)(...args);
  },
}) as Router;

export default routerProxy;
