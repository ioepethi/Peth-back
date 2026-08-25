import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Public routes ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      where: { published: true, deletedAt: null },
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { projects: true } } },
    });
    return success(res, categories, "Published categories");
  })
);

router.get(
  "/:slug",
  asyncHandler(async (req, res) => {
    const { slug } = req.params;
    const category = await prisma.category.findFirst({
      where: { slug, published: true, deletedAt: null },
      include: { _count: { select: { projects: true } } },
    });
    if (!category) throw new NotFoundError("Category not found");
    return success(res, category, "Category");
  })
);

export default router;
