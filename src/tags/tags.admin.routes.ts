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

const createTagSchema = z
  .object({
    name: z.string().min(1),
  })
  .strict();

const updateTagSchema = z
  .object({
    name: z.string().min(1).optional(),
  })
  .strict();

// ── Admin routes ──

router.get(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (_req, res) => {
    const tags = await prisma.tag.findMany({
      orderBy: { name: "asc" },
    });
    return success(res, tags, "All tags (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createTagSchema.parse(req.body);

    const slug = await uniqueSlug(body.name, async (s) => {
      const existing = await prisma.tag.findFirst({
        where: { slug: s },
        select: { id: true },
      });
      return !!existing;
    });

    const tag = await prisma.tag.create({
      data: { name: body.name, slug },
    });

    await logAudit(req, "CREATE", "Tag", tag.id, { data: body });
    return created(res, tag, "Tag created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateTagSchema.parse(req.body);

    const existing = await prisma.tag.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Tag not found");

    let slug = existing.slug;
    if (body.name && body.name !== existing.name) {
      slug = await uniqueSlug(body.name, async (s) => {
        const found = await prisma.tag.findFirst({
          where: { slug: s, NOT: { id } },
          select: { id: true },
        });
        return !!found;
      });
    }

    const updated = await prisma.tag.update({
      where: { id },
      data: { ...body, slug },
    });

    await logAudit(req, "UPDATE", "Tag", id, { changes: body });
    return success(res, updated, "Tag updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.tag.findUnique({
      where: { id },
      include: { _count: { select: { projects: true } } },
    });
    if (!existing) throw new NotFoundError("Tag not found");

    if (existing._count.projects > 0) {
      throw new ConflictError(
        "Cannot delete a tag that is used by projects"
      );
    }

    await prisma.tag.delete({ where: { id } });

    await logAudit(req, "DELETE", "Tag", id);
    return success(res, null, "Tag deleted");
  })
);

export default router;
