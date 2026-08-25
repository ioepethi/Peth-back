import { Router } from "express";
import { prisma } from "../database/prisma.js";
import { asyncHandler } from "../common/async-handler.js";
import { success, successWithPagination, parsePagination, paginationMeta } from "../common/response.js";
import { authGuard, adminGuard } from "../auth/guards.js";

const router = Router();

// ── Admin: List audit logs ──

router.get(
  "/",
  authGuard,
  adminGuard,
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as any);
    const where: any = {};

    if (req.query.userId) where.userId = req.query.userId as string;
    if (req.query.action) where.action = req.query.action as string;
    if (req.query.entity) where.entity = req.query.entity as string;

    const [total, logs] = await Promise.all([
      prisma.auditLog.count({ where }),
      prisma.auditLog.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          user: {
            select: { id: true, name: true, email: true },
          },
        },
      }),
    ]);

    const data = logs.map((log) => ({
      ...log,
      metadata: log.metadata ? JSON.parse(log.metadata) : null,
    }));

    return successWithPagination(res, data, paginationMeta(page, limit, total));
  })
);

export default router;
