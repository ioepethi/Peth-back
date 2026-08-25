import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Public: Get published social links ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const links = await prisma.socialLink.findMany({
      where: { published: true },
      orderBy: { sortOrder: "asc" },
    });
    return success(res, links, "Social links");
  })
);

export default router;
