import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success, created } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Schemas ──

const createServiceSchema = z
  .object({
    number: z.string().optional(),
    title: z.string().min(1),
    description: z.string().optional(),
    icon: z.string().nullable().optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const updateServiceSchema = z
  .object({
    number: z.string().optional(),
    title: z.string().min(1).optional(),
    description: z.string().optional(),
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

// ── Admin routes ──

router.get(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({
      where: { deletedAt: null },
      orderBy: { sortOrder: "asc" },
    });
    return success(res, services, "All services (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createServiceSchema.parse(req.body);
    const service = await prisma.service.create({ data: body });
    await logAudit(req, "CREATE", "Service", service.id, { data: body });
    return created(res, service, "Service created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateServiceSchema.parse(req.body);

    const existing = await prisma.service.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundError("Service not found");

    const updated = await prisma.service.update({
      where: { id },
      data: body,
    });

    await logAudit(req, "UPDATE", "Service", id, { changes: body });
    return success(res, updated, "Service updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.service.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundError("Service not found");

    await prisma.service.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await logAudit(req, "DELETE", "Service", id);
    return success(res, null, "Service deleted");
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
        prisma.service.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER", "Service", undefined, {
      count: items.length,
    });
    return success(res, { reordered: items.length }, "Services reordered");
  })
);

export default router;
