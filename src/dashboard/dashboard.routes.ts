import { Router } from "express";
import { prisma } from "../database/prisma.js";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { authGuard, adminGuard } from "../auth/guards.js";

const router = Router();

// ── Admin: Dashboard statistics ──

router.get(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (_req, res) => {
    const [
      totalProjects,
      publishedProjects,
      draftProjects,
      featuredProjects,
      totalCategories,
      totalMedia,
      totalServices,
      totalSkills,
      totalTestimonials,
      unreadContactMessages,
    ] = await Promise.all([
      prisma.project.count({ where: { deletedAt: null } }),
      prisma.project.count({ where: { deletedAt: null, published: true } }),
      prisma.project.count({ where: { deletedAt: null, published: false } }),
      prisma.project.count({ where: { deletedAt: null, featured: true } }),
      prisma.category.count({ where: { deletedAt: null } }),
      prisma.media.count(),
      prisma.service.count({ where: { deletedAt: null } }),
      prisma.skill.count(),
      prisma.testimonial.count({ where: { deletedAt: null } }),
      prisma.contactMessage.count({ where: { status: "NEW" } }),
    ]);

    return success(res, {
      totalProjects,
      publishedProjects,
      draftProjects,
      featuredProjects,
      totalCategories,
      totalMedia,
      totalServices,
      totalSkills,
      totalTestimonials,
      unreadContactMessages,
    });
  })
);

export default router;
