import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Public routes ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const tools = await prisma.tool.findMany({
      where: { published: true },
      orderBy: { sortOrder: "asc" },
    });
    return success(res, tools, "Published tools");
  })
);

export default router;
