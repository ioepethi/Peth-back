import { Router } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";
import { config } from "../config/env.js";
import { sendContactNotification } from "./email.service.js";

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

export default router;
