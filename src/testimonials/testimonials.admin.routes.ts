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

const createTestimonialSchema = z
  .object({
    clientName: z.string().min(1),
    position: z.string().nullable().optional(),
    company: z.string().nullable().optional(),
    photo: z.string().nullable().optional(),
    testimonial: z.string().optional(),
    rating: z.number().int().min(1).max(5).optional(),
    sortOrder: z.number().int().optional(),
    published: z.boolean().optional(),
  })
  .strict();

const updateTestimonialSchema = z
  .object({
    clientName: z.string().min(1).optional(),
    position: z.string().nullable().optional(),
    company: z.string().nullable().optional(),
    photo: z.string().nullable().optional(),
    testimonial: z.string().optional(),
    rating: z.number().int().min(1).max(5).optional(),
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
    const testimonials = await prisma.testimonial.findMany({
      where: { deletedAt: null },
      orderBy: { sortOrder: "asc" },
    });
    return success(res, testimonials, "All testimonials (admin)");
  })
);

router.post(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const body = createTestimonialSchema.parse(req.body);
    const testimonial = await prisma.testimonial.create({ data: body });
    await logAudit(req, "CREATE", "Testimonial", testimonial.id, {
      data: body,
    });
    return created(res, testimonial, "Testimonial created");
  })
);

router.patch(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const body = updateTestimonialSchema.parse(req.body);

    const existing = await prisma.testimonial.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundError("Testimonial not found");

    const updated = await prisma.testimonial.update({
      where: { id },
      data: body,
    });

    await logAudit(req, "UPDATE", "Testimonial", id, { changes: body });
    return success(res, updated, "Testimonial updated");
  })
);

router.delete(
  "/:id",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { id } = req.params;

    const existing = await prisma.testimonial.findFirst({
      where: { id, deletedAt: null },
    });
    if (!existing) throw new NotFoundError("Testimonial not found");

    await prisma.testimonial.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await logAudit(req, "DELETE", "Testimonial", id);
    return success(res, null, "Testimonial deleted");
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
        prisma.testimonial.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    await logAudit(req, "REORDER", "Testimonial", undefined, {
      count: items.length,
    });
    return success(
      res,
      { reordered: items.length },
      "Testimonials reordered"
    );
  })
);

export default router;
