import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success, created } from "../common/response.js";
import { NotFoundError, ConflictError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";
import { toSlug, uniqueSlug } from "../common/slug.js";

const router = Router();

// ── Schemas ──

const createCategorySchema = z
  .object({
    name: z.string().min(1),
    description: z.string().nullable().optional(),
    thumbnailMediaId: z.string().nullable().optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const updateCategorySchema = z
  .object({
    name: z.string().min(1).optional(),
    description: z.string().nullable().optional(),
    thumbnailMediaId: z.string().nullable().optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const reorderSchema = z.object({
  items: z.array(
    z.object({
      id: z.string().min(1),
      sortOrder: z.number().int(),
    })
  ),
});

// ── Admin routes ──

router.get(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      where: { deletedAt: null },
      orderBy: { sortOrder: "asc" },
      include: { _count: { select: { projects: true } } },
    });
    return success(res, categories, "All categories (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createCategorySchema.parse(req.body);

    const slug = await uniqueSlug(body.name, async (s) => {
      const existing = await prisma.category.findFirst({
        where: { slug: s, deletedAt: null },
        select: { id: true },
      });
      return !!existing;
    });

    const category = await prisma.category.create({
      data: { ...body, slug },
    });

    await logAudit(req, "CREATE", "Category", category.id, { data: body });
    return created(res, category, "Category created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateCategorySchema.parse(req.body);

    const existing = await prisma.category.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundError("Category not found");

    let slug = existing.slug;
    if (body.name && body.name !== existing.name) {
      slug = await uniqueSlug(body.name, async (s) => {
        const found = await prisma.category.findFirst({
          where: { slug: s, deletedAt: null, NOT: { id } },
          select: { id: true },
        });
        return !!found;
      });
    }

    const updated = await prisma.category.update({
      where: { id },
      data: { ...body, slug },
    });

    await logAudit(req, "UPDATE", "Category", id, { changes: body });
    return success(res, updated, "Category updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.category.findFirst({
      where: { id, deletedAt: null },
      include: { _count: { select: { projects: true } } },
    });
    if (!existing) throw new NotFoundError("Category not found");

    if (existing._count.projects > 0) {
      throw new ConflictError(
        "Cannot delete a category that has projects assigned"
      );
    }

    await prisma.category.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await logAudit(req, "DELETE", "Category", id);
    return success(res, null, "Category deleted");
  })
);

router.post(
  "/reorder",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { items } = reorderSchema.parse(req.body);

    await prisma.$transaction(
      items.map((item) =>
        prisma.category.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER", "Category", undefined, {
      count: items.length,
    });
    return success(res, { reordered: items.length }, "Categories reordered");
  })
);

export default router;
