import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Public routes ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const steps = await prisma.designProcessStep.findMany({
      where: { published: true },
      orderBy: { sortOrder: "asc" },
    });
    return success(res, steps, "Published design process steps");
  })
);

export default router;
