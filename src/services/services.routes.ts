import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Public routes ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const services = await prisma.service.findMany({
      where: { published: true, deletedAt: null },
      orderBy: { sortOrder: "asc" },
    });
    return success(res, services, "Published services");
  })
);

export default router;
