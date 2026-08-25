import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";
import { getOrCreateSettings } from "./settings.helpers.js";

const router = Router();

router.use(authGuard, adminGuard);

const updateSettingsSchema = z
  .object({
    siteTitle: z.string().optional(),
    siteDescription: z.string().optional(),
    logo: z.string().nullable().optional(),
    favicon: z.string().nullable().optional(),
    defaultSeoTitle: z.string().optional(),
    defaultSeoDescription: z.string().optional(),
    defaultSeoImage: z.string().nullable().optional(),
    footerText: z.string().nullable().optional(),
    contactEmail: z.string().email().nullable().optional(),
    contactPhone: z.string().nullable().optional(),
    contactLocation: z.string().nullable().optional(),
    availabilityText: z.string().nullable().optional(),
    copyrightText: z.string().nullable().optional(),
    googleAnalyticsId: z.string().nullable().optional(),
    socialSharingImage: z.string().nullable().optional(),
  })
  .strict();

// ── Admin: Get full settings ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const settings = await getOrCreateSettings();
    return success(res, settings, "Settings (admin)");
  })
);

// ── Admin: Update settings ──

router.patch(
  "/",
  asyncHandler(async (req, res) => {
    const body = updateSettingsSchema.parse(req.body);
    const settings = await getOrCreateSettings();

    const updated = await prisma.settings.update({
      where: { id: settings.id },
      data: body,
    });

    await logAudit(req, "UPDATE_SETTINGS", "Settings", updated.id, { changes: body });
    return success(res, updated, "Settings updated");
  })
);

export default router;
