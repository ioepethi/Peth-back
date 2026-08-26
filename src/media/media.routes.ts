import { Router } from "express";
import { asyncHandler } from "../common/async-handler.js";
import { NotFoundError } from "../common/errors.js";
import { prisma } from "../database/prisma.js";

const router = Router();

// ── Serve media file by storageKey ──
// Files are stored as base64 in D1 (MediaData table) and served via this endpoint.
// URL format: /api/v1/media/:year/:month/:filename/file
router.get(
    "/:year/:month/:filename/file",
    asyncHandler(async (req, res) => {
        const storageKey = `${req.params.year}/${req.params.month}/${req.params.filename}`;

        const media = await prisma.media.findFirst({
            where: { storageKey },
            select: { id: true, mimeType: true, originalFilename: true },
        });

        if (!media) throw new NotFoundError("Media not found");

        const fileData = await prisma.mediaData.findUnique({
            where: { mediaId: media.id },
        });

        if (!fileData) throw new NotFoundError("File data not found");

        // Decode base64 and serve
        const buffer = Buffer.from(fileData.data, "base64");

        res.setHeader("Content-Type", media.mimeType);
        res.setHeader("Content-Length", buffer.length);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Content-Disposition", `inline; filename="${media.originalFilename}"`);

        return res.send(buffer);
    })
);

// ── Serve media file by media ID ──
router.get(
    "/:id/file",
    asyncHandler(async (req, res) => {
        const media = await prisma.media.findUnique({
            where: { id: req.params.id },
            select: { id: true, mimeType: true, originalFilename: true },
        });

        if (!media) throw new NotFoundError("Media not found");

        const fileData = await prisma.mediaData.findUnique({
            where: { mediaId: media.id },
        });

        if (!fileData) throw new NotFoundError("File data not found");

        const buffer = Buffer.from(fileData.data, "base64");

        res.setHeader("Content-Type", media.mimeType);
        res.setHeader("Content-Length", buffer.length);
        res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        res.setHeader("Content-Disposition", `inline; filename="${media.originalFilename}"`);

        return res.send(buffer);
    })
);

export default router;
