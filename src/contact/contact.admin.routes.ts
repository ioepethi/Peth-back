import { Router } from "express";
import { z } from "zod";
import { asyncHandler } from "../common/async-handler.js";
import { success, successWithPagination, parsePagination, paginationMeta } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { prisma } from "../database/prisma.js";

const router = Router();

router.use(authGuard, adminGuard);

const updateMessageSchema = z.object({
  status: z.enum(["NEW", "READ", "ARCHIVED"]).optional(),
});

// ── Admin: List contact messages ──

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as any);
    const where: any = {};

    if (req.query.status) where.status = req.query.status as string;

    const [total, messages] = await Promise.all([
      prisma.contactMessage.count({ where }),
      prisma.contactMessage.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return successWithPagination(res, messages, paginationMeta(page, limit, total));
  })
);

// ── Admin: Get single contact message ──

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const message = await prisma.contactMessage.findUnique({ where: { id: req.params.id } });
    if (!message) throw new NotFoundError("Contact message not found");

    // Auto-mark as READ when viewed
    if (message.status === "NEW") {
      const updated = await prisma.contactMessage.update({
        where: { id: req.params.id },
        data: { status: "READ" },
      });
      return success(res, updated);
    }

    return success(res, message);
  })
);

// ── Admin: Update contact message status ──

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const body = updateMessageSchema.parse(req.body);
    const existing = await prisma.contactMessage.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new NotFoundError("Contact message not found");

    const message = await prisma.contactMessage.update({
      where: { id: req.params.id },
      data: { status: body.status ?? undefined },
    });

    await logAudit(req, "UPDATE_CONTACT_MESSAGE", "ContactMessage", message.id, { status: message.status });
    return success(res, message, "Contact message updated");
  })
);

// ── Admin: Delete contact message ──

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const message = await prisma.contactMessage.findUnique({ where: { id: req.params.id } });
    if (!message) throw new NotFoundError("Contact message not found");

    await prisma.contactMessage.delete({ where: { id: req.params.id } });

    await logAudit(req, "DELETE_CONTACT_MESSAGE", "ContactMessage", message.id);
    return success(res, null, "Contact message deleted");
  })
);

export default router;
