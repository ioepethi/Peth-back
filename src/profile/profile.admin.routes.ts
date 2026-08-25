import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";
import { getOrCreateProfile } from "./profile.helpers.js";

const router = Router();

router.use(authGuard, adminGuard);

const updateProfileSchema = z
  .object({
    name: z.string().min(1).optional(),
    shortName: z.string().min(1).optional(),
    role: z.string().min(1).optional(),
    secondaryRole: z.string().min(1).optional(),
    bio: z.string().optional(),
    shortBio: z.string().optional(),
    personalStatement: z.string().optional(),
    intro: z.string().optional(),
    tagline: z.string().optional(),
    philosophy: z.string().optional(),
    location: z.string().optional(),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    profileImageMediaId: z.string().nullable().optional(),
    cvMediaId: z.string().nullable().optional(),
    yearsExperience: z.string().optional(),
    projectCount: z.string().optional(),
    availabilityStatus: z.string().optional(),
  })
  .strict();

// ── Admin: Get full profile ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const profile = await getOrCreateProfile();
    return success(res, profile, "Profile (admin)");
  })
);

// ── Admin: Update profile ──

router.patch(
  "/",
  asyncHandler(async (req, res) => {
    const body = updateProfileSchema.parse(req.body);
    const profile = await getOrCreateProfile();

    if (body.profileImageMediaId) {
      const media = await prisma.media.findUnique({ where: { id: body.profileImageMediaId } });
      if (!media) throw new NotFoundError("Media not found for profileImageMediaId");
    }
    if (body.cvMediaId) {
      const media = await prisma.media.findUnique({ where: { id: body.cvMediaId } });
      if (!media) throw new NotFoundError("Media not found for cvMediaId");
    }

    const updated = await prisma.profile.update({
      where: { id: profile.id },
      data: body,
    });

    await logAudit(req, "UPDATE_PROFILE", "Profile", updated.id, { changes: body });
    return success(res, updated, "Profile updated");
  })
);

export default router;
