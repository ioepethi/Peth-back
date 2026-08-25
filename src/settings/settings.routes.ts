import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { success } from "../common/response.js";
import { getOrCreateSettings, buildPublicSettings } from "./settings.helpers.js";

const router = Router();

// ── Public: Get settings ──

router.get(
  "/",
  asyncHandler(async (_req, res) => {
    const settings = await getOrCreateSettings();
    return success(res, buildPublicSettings(settings), "Settings");
  })
);

export default router;
