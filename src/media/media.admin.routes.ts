import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import path from "path";
import { prisma } from "../database/prisma.js";
import { asyncHandler } from "../common/async-handler.js";
import { success, created, successWithPagination, parsePagination, paginationMeta } from "../common/response.js";
import { NotFoundError, BadRequestError, InvalidFileTypeError, FileTooLargeError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { getStorageProvider } from "../storage/index.js";
import { config } from "../config/env.js";

const router = Router();

// All admin routes require auth + admin role
router.use(authGuard, adminGuard);

// ── Multer config ──

const storage = multer.memoryStorage();

const ALLOWED_MIME_TYPES = [
  "image/jpeg", "image/png", "image/webp", "image/avif", "image/gif", "image/svg+xml",
  "video/mp4", "video/webm", "video/quicktime",
  "application/pdf",
];

const ALLOWED_EXTENSIONS = [
  ".jpg", ".jpeg", ".png", ".webp", ".avif", ".gif", ".svg",
  ".mp4", ".webm", ".mov",
  ".pdf",
];

const maxFileSize = config.upload.maxFileSizeMb * 1024 * 1024;

const upload = multer({
  storage,
  limits: { fileSize: maxFileSize },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const mimeOk = ALLOWED_MIME_TYPES.includes(file.mimetype);
    const extOk = ALLOWED_EXTENSIONS.includes(ext);
    if (!mimeOk || !extOk) {
      cb(new InvalidFileTypeError(
        `File type not allowed: ${file.mimetype} (${ext}). Allowed: images (jpg, png, webp, avif, gif, svg), video (mp4, webm, mov), documents (pdf)`
      ));
      return;
    }
    cb(null, true);
  },
});

// ── Schemas ──

const updateMediaSchema = z.object({
  caption: z.string().optional().nullable(),
  altText: z.string().optional().nullable(),
  sortOrder: z.number().int().optional(),
  published: z.boolean().optional(),
  projectId: z.string().uuid().optional().nullable(),
});

const reorderSchema = z.object({
  items: z.array(z.object({ id: z.string().uuid(), sortOrder: z.number().int() })),
});

// ── Helpers ──

function detectMediaType(mimeType: string): string {
  if (mimeType.startsWith("image/")) return "IMAGE";
  if (mimeType.startsWith("video/")) return "VIDEO";
  if (mimeType === "application/pdf") return "DOCUMENT";
  return "DOCUMENT";
}

function mapMedia(m: any) {
  return {
    id: m.id,
    projectId: m.projectId,
    type: m.type,
    mimeType: m.mimeType,
    originalFilename: m.originalFilename,
    url: m.url,
    thumbnailUrl: m.thumbnailUrl,
    width: m.width,
    height: m.height,
    duration: m.duration,
    fileSize: m.fileSize,
    caption: m.caption,
    altText: m.altText,
    sortOrder: m.sortOrder,
    isCover: m.isCover,
    published: m.published,
    createdAt: m.createdAt,
    updatedAt: m.updatedAt,
  };
}

// ── Upload media ──

router.post(
  "/upload",
  upload.array("files", 20),
  asyncHandler(async (req, res) => {
    const files = req.files as Express.Multer.File[];
    if (!files || files.length === 0) {
      throw new BadRequestError("No files uploaded. Use multipart/form-data with a 'files' field.");
    }

    const projectId = req.body.projectId || null;
    const storageProvider = getStorageProvider();

    const results: any[] = [];

    for (const file of files) {
      if (file.size > maxFileSize) {
        throw new FileTooLargeError(`File "${file.originalname}" exceeds max size of ${config.upload.maxFileSizeMb}MB`);
      }

      const uploaded = await storageProvider.save(file.buffer, file.originalname, file.mimetype, {
        generateThumbnail: true,
      });

      const media = await prisma.media.create({
        data: {
          projectId: projectId ?? null,
          type: detectMediaType(file.mimetype),
          mimeType: file.mimetype,
          originalFilename: file.originalname,
          storageKey: uploaded.storageKey,
          url: uploaded.url,
          thumbnailUrl: uploaded.thumbnailUrl ?? null,
          width: uploaded.width ?? null,
          height: uploaded.height ?? null,
          fileSize: uploaded.fileSize,
          sortOrder: 0,
          isCover: false,
          published: true,
        },
      });

      results.push(mapMedia(media));
    }

    await logAudit(req, "UPLOAD_MEDIA", "Media", undefined, {
      count: results.length,
      projectId: projectId ?? null,
    });

    return created(res, results, `${results.length} file(s) uploaded successfully`);
  })
);

// ── List media ──

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as any);
    const where: any = {};

    if (req.query.projectId) where.projectId = req.query.projectId as string;
    if (req.query.type) where.type = req.query.type as string;

    const [total, media] = await Promise.all([
      prisma.media.count({ where }),
      prisma.media.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return successWithPagination(res, media.map(mapMedia), paginationMeta(page, limit, total));
  })
);

// ── Get single media ──

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media) throw new NotFoundError("Media not found");
    return success(res, mapMedia(media));
  })
);

// ── Update media ──

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const body = updateMediaSchema.parse(req.body);
    const existing = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new NotFoundError("Media not found");

    const media = await prisma.media.update({
      where: { id: req.params.id },
      data: {
        caption: body.caption ?? undefined,
        altText: body.altText ?? undefined,
        sortOrder: body.sortOrder ?? undefined,
        published: body.published ?? undefined,
        projectId: body.projectId ?? undefined,
      },
    });

    await logAudit(req, "UPDATE_MEDIA", "Media", media.id);
    return success(res, mapMedia(media), "Media updated successfully");
  })
);

// ── Delete media ──

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media) throw new NotFoundError("Media not found");

    const storageProvider = getStorageProvider();
    await storageProvider.delete(media.storageKey);

    // Clear references
    if (media.isCover && media.projectId) {
      await prisma.project.updateMany({
        where: { coverMediaId: media.id },
        data: { coverMediaId: null },
      });
    }
    await prisma.profile.updateMany({
      where: { profileImageMediaId: media.id },
      data: { profileImageMediaId: null },
    });
    await prisma.profile.updateMany({
      where: { cvMediaId: media.id },
      data: { cvMediaId: null },
    });
    await prisma.category.updateMany({
      where: { thumbnailMediaId: media.id },
      data: { thumbnailMediaId: null },
    });

    await prisma.media.delete({ where: { id: req.params.id } });

    await logAudit(req, "DELETE_MEDIA", "Media", media.id);
    return success(res, null, "Media deleted successfully");
  })
);

// ── Reorder media ──

router.post(
  "/reorder",
  asyncHandler(async (req, res) => {
    const body = reorderSchema.parse(req.body);

    await prisma.$transaction(
      body.items.map((item) =>
        prisma.media.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    return success(res, null, "Media reordered successfully");
  })
);

// ── Set cover ──

router.post(
  "/:id/set-cover",
  asyncHandler(async (req, res) => {
    const media = await prisma.media.findUnique({ where: { id: req.params.id } });
    if (!media) throw new NotFoundError("Media not found");
    if (!media.projectId) {
      throw new BadRequestError("Media must be associated with a project to set as cover");
    }

    await prisma.$transaction([
      prisma.media.updateMany({
        where: { projectId: media.projectId, isCover: true },
        data: { isCover: false },
      }),
      prisma.media.update({
        where: { id: media.id },
        data: { isCover: true },
      }),
      prisma.project.update({
        where: { id: media.projectId },
        data: { coverMediaId: media.id },
      }),
    ]);

    const updated = await prisma.media.findUnique({ where: { id: media.id } });
    await logAudit(req, "SET_COVER", "Media", media.id, { projectId: media.projectId });
    return success(res, mapMedia(updated), "Cover image set successfully");
  })
);

export default router;
