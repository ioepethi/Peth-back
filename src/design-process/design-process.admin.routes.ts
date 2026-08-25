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

const createDesignProcessStepSchema = z
  .object({
    number: z.string().optional(),
    title: z.string().min(1),
    description: z.string().optional(),
    icon: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const updateDesignProcessStepSchema = z
  .object({
    number: z.string().optional(),
    title: z.string().min(1).optional(),
    description: z.string().optional(),
    icon: z.string().nullable().optional(),
    image: z.string().nullable().optional(),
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
    const steps = await prisma.designProcessStep.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return success(res, steps, "All design process steps (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createDesignProcessStepSchema.parse(req.body);
    const step = await prisma.designProcessStep.create({ data: body });
    await logAudit(req, "CREATE", "DesignProcessStep", step.id, {
      data: body,
    });
    return created(res, step, "Design process step created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateDesignProcessStepSchema.parse(req.body);

    const existing = await prisma.designProcessStep.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundError("Design process step not found");

    const updated = await prisma.designProcessStep.update({
      where: { id },
      data: body,
    });

    await logAudit(req, "UPDATE", "DesignProcessStep", id, { changes: body });
    return success(res, updated, "Design process step updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.designProcessStep.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundError("Design process step not found");

    await prisma.designProcessStep.delete({ where: { id } });

    await logAudit(req, "DELETE", "DesignProcessStep", id);
    return success(res, null, "Design process step deleted");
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
        prisma.designProcessStep.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER", "DesignProcessStep", undefined, {
      count: items.length,
    });
    return success(
      res,
      { reordered: items.length },
      "Design process steps reordered"
    );
  })
);

export default router;
