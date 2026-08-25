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

const createSkillSchema = z
  .object({
    name: z.string().min(1),
    icon: z.string().nullable().optional(),
    level: z.number().int().min(0).max(100).nullable().optional(),
    yearsExperience: z.number().int().min(0).nullable().optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const updateSkillSchema = z
  .object({
    name: z.string().min(1).optional(),
    icon: z.string().nullable().optional(),
    level: z.number().int().min(0).max(100).nullable().optional(),
    yearsExperience: z.number().int().min(0).nullable().optional(),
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
    const skills = await prisma.skill.findMany({
      orderBy: { sortOrder: "asc" },
    });
    return success(res, skills, "All skills (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createSkillSchema.parse(req.body);
    const skill = await prisma.skill.create({ data: body });
    await logAudit(req, "CREATE", "Skill", skill.id, { data: body });
    return created(res, skill, "Skill created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateSkillSchema.parse(req.body);

    const existing = await prisma.skill.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Skill not found");

    const updated = await prisma.skill.update({
      where: { id },
      data: body,
    });

    await logAudit(req, "UPDATE", "Skill", id, { changes: body });
    return success(res, updated, "Skill updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.skill.findUnique({ where: { id } });
    if (!existing) throw new NotFoundError("Skill not found");

    await prisma.skill.delete({ where: { id } });

    await logAudit(req, "DELETE", "Skill", id);
    return success(res, null, "Skill deleted");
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
        prisma.skill.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER", "Skill", undefined, {
      count: items.length,
    });
    return success(res, { reordered: items.length }, "Skills reordered");
  })
);

export default router;
