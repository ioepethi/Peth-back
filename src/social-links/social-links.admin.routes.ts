import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success, created } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";

const router = Router();

router.use(authGuard, adminGuard);

const createSocialLinkSchema = z
  .object({
    platform: z.string().min(1),
    label: z.string().min(1),
    url: z.string().url(),
    icon: z.string().nullable().optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const updateSocialLinkSchema = z
  .object({
    platform: z.string().min(1).optional(),
    label: z.string().min(1).optional(),
    url: z.string().url().optional(),
    icon: z.string().nullable().optional(),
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

// ── Admin: List all social links ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const links = await prisma.socialLink.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return success(res, links, "All social links (admin)");
  })
);

// ── Admin: Create social link ──

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = createSocialLinkSchema.parse(req.body);
    const link = await prisma.socialLink.create({ data: body });
    await logAudit(req, "CREATE_SOCIAL_LINK", "SocialLink", link.id, { data: body });
    return created(res, link, "Social link created");
  })
);

// ── Admin: Update social link ──

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateSocialLinkSchema.parse(req.body);

    const existing = await prisma.socialLink.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Social link not found");

    const updated = await prisma.socialLink.update({
      where: { id },
      data: body,
    });

    await logAudit(req, "UPDATE_SOCIAL_LINK", "SocialLink", id, { changes: body });
    return success(res, updated, "Social link updated");
  })
);

// ── Admin: Delete social link ──

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.socialLink.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Social link not found");

    await prisma.socialLink.delete({ where: { id } });
    await logAudit(req, "DELETE_SOCIAL_LINK", "SocialLink", id);
    return success(res, null, "Social link deleted");
  })
);

// ── Admin: Reorder social links ──

router.post(
  "/reorder",
  asyncHandler(async (req, res) => {
    const { items } = reorderSchema.parse(req.body);

    await prisma.$transaction(
      items.map((item) =>
        prisma.socialLink.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER_SOCIAL_LINKS", "SocialLink", undefined, { count: items.length });
    return success(res, { reordered: items.length }, "Social links reordered");
  })
);

export default router;
