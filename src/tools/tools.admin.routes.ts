import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success, created } from "../common/response.js";
import { NotFoundError, ConflictError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Schemas ──

const createToolSchema = z
  .object({
    name: z.string().min(1),
    icon: z.string().nullable().optional(),
    published: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  })
  .strict();

const updateToolSchema = z
  .object({
    name: z.string().min(1).optional(),
    icon: z.string().nullable().optional(),
    published: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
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
    const tools = await prisma.tool.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return success(res, tools, "All tools (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createToolSchema.parse(req.body);
    const tool = await prisma.tool.create({ data: body });
    await logAudit(req, "CREATE", "Tool", tool.id, { data: body });
    return created(res, tool, "Tool created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateToolSchema.parse(req.body);

    const existing = await prisma.tool.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Tool not found");

    const updated = await prisma.tool.update({
      where: { id },
      data: body,
    });

    await logAudit(req, "UPDATE", "Tool", id, { changes: body });
    return success(res, updated, "Tool updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.tool.findUnique({
      where: { id },
      include: { _count: { select: { projects: true } } },
    });
    if (!existing) throw new NotFoundError("Tool not found");

    if (existing._count.projects > 0) {
      throw new ConflictError(
        "Cannot delete a tool that is used by projects"
      );
    }

    await prisma.tool.delete({ where: { id } });

    await logAudit(req, "DELETE", "Tool", id);
    return success(res, null, "Tool deleted");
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
        prisma.tool.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER", "Tool", undefined, {
      count: items.length,
    });
    return success(res, { reordered: items.length }, "Tools reordered");
  })
);

export default router;
