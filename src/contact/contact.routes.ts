import { Router } from "express";
import { z } from "zod";
import { simpleRateLimit as rateLimit } from "../common/rate-limit.js";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";
import { config } from "../config/env.js";
import { sendContactNotification } from "./email.service.js";

// Lazy router factory — rate limiters use setInterval which can't run at module load on Workers
let _router: Router | null = null;

function createRouter(): Router {
  const router = Router();

  // ── Rate limiter for contact form ──
  const contactLimiter = rateLimit({
    windowMs: config.rateLimit.windowMs,
    max: config.rateLimit.contactMax,
    message: {
      success: false,
      error: { code: "RATE_LIMITED", message: "Too many contact form submissions. Please try again later." },
    },
  });

  const submitContactSchema = z.object({
    name: z.string().min(1).max(100),
    email: z.string().email(),
    subject: z.string().max(200).optional(),
    message: z.string().min(10).max(5000),
    // Honeypot field — should be empty (spam protection)
    website: z.string().max(0).optional(),
  });

  // ── Public: Submit contact form ──

  router.post(
    "/",
    contactLimiter,
    asyncHandler(async (req, res) => {
      const body = submitContactSchema.parse(req.body);

      // Honeypot check — if filled, silently accept but don't save (spam bot)
      if (body.website) {
        return success(res, null, "Message received");
      }

      const message = await prisma.contactMessage.create({
        data: {
          name: body.name,
          email: body.email.toLowerCase(),
          subject: body.subject ?? null,
          message: body.message,
          ipAddress: req.ip ?? null,
          userAgent: req.get("user-agent") ?? null,
        },
      });

      // Send email notification (non-blocking)
      sendContactNotification(message).catch((err) => {
        console.error("[EMAIL] Failed to send contact notification:", err);
      });

      return success(res, { id: message.id }, "Message sent successfully");
    })
  );

  return router;
}

// Export a lazy callable router
function lazyRouter(): Router {
  if (!_router) _router = createRouter();
  return _router;
}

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
