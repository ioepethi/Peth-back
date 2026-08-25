import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";
import { NAV_LINKS, getOrCreateProfile, resolveMediaUrl } from "./profile.helpers.js";

const router = Router();

// ── Public: Get profile (shaped to match frontend `site` object) ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const profile = await getOrCreateProfile();
    const [socialLinks, cvUrl, profileImageUrl] = await Promise.all([
      prisma.socialLink.findMany({ where: { published: true }, orderBy: { sortOrder: "asc" } }),
      resolveMediaUrl(profile.cvMediaId),
      resolveMediaUrl(profile.profileImageMediaId),
    ]);

    const social: Record<string, string> = {};
    for (const link of socialLinks) {
      social[link.platform] = link.url;
    }

    const site = {
      name: profile.name,
      shortName: profile.shortName,
      role: profile.role,
      roleExtended: `${profile.role} & ${profile.secondaryRole}`,
      intro: profile.intro,
      tagline: profile.tagline,
      bio: profile.bio,
      philosophy: profile.philosophy,
      location: profile.location,
      email: profile.email,
      phone: profile.phone,
      experienceYears: profile.yearsExperience,
      projectCount: profile.projectCount,
      social,
      cvUrl,
      profileImageUrl,
      availabilityStatus: profile.availabilityStatus,
      navLinks: NAV_LINKS,
    };

    return success(res, site, "Profile");
  })
);

export default router;
