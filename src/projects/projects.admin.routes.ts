import { Router } from "express";
import { prisma } from "../database/prisma.js";
import { asyncHandler } from "../common/async-handler.js";
import { success, created, successWithPagination, parsePagination, paginationMeta } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { authGuard, adminGuard } from "../auth/guards.js";
import { logAudit } from "../audit/audit.service.js";
import { uniqueSlug } from "../common/slug.js";
import { createProjectSchema, updateProjectSchema, reorderSchema, mapProject } from "./project.helpers.js";

const router = Router();

// All admin routes require auth + admin role
router.use(authGuard, adminGuard);

// ── Admin: List projects ──

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as any);
    const where: any = { deletedAt: null };

    if (req.query.published === "true") where.published = true;
    if (req.query.published === "false") where.published = false;
    if (req.query.featured === "true") where.featured = true;
    if (req.query.category) {
      where.category = { slug: req.query.category as string };
    }
    if (req.query.search) {
      const term = req.query.search as string;
      where.OR = [
        { title: { contains: term } },
        { client: { contains: term } },
      ];
    }

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: "desc" },
        include: {
          category: true,
          coverMedia: true,
          tags: { include: { tag: true } },
          tools: { include: { tool: true } },
          _count: { select: { media: true } },
        },
      }),
    ]);

    return successWithPagination(
      res,
      projects.map((p) => ({
        ...mapProject(p),
        mediaCount: (p as any)._count?.media ?? 0,
      })),
      paginationMeta(page, limit, total)
    );
  })
);

// ── Admin: Get single project (full detail) ──

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: {
        category: true,
        coverMedia: true,
        media: { orderBy: { sortOrder: "asc" } },
        caseStudy: true,
        tags: { include: { tag: true } },
        tools: { include: { tool: true } },
      },
    });
    if (!project) throw new NotFoundError("Project not found");

    const result = {
      ...mapProject(project),
      media: (project as any).media?.map((m: any) => ({
        id: m.id,
        type: m.type,
        url: m.url,
        thumbnailUrl: m.thumbnailUrl,
        width: m.width,
        height: m.height,
        duration: m.duration,
        caption: m.caption,
        altText: m.altText,
        sortOrder: m.sortOrder,
        isCover: m.isCover,
        published: m.published,
        mimeType: m.mimeType,
        fileSize: m.fileSize,
        originalFilename: m.originalFilename,
      })),
      caseStudy: (project as any).caseStudy
        ? {
            ...(project as any).caseStudy,
            sections: JSON.parse((project as any).caseStudy.sections || "[]"),
          }
        : null,
    };

    return success(res, result);
  })
);

// ── Admin: Create project ──

router.post(
  "/",
  asyncHandler(async (req, res) => {
    const body = createProjectSchema.parse(req.body);

    const slug = await uniqueSlug(body.title, async (s) => {
      const existing = await prisma.project.findFirst({ where: { slug: s } });
      return !!existing;
    });

    const project = await prisma.project.create({
      data: {
        title: body.title,
        slug,
        categoryId: body.categoryId ?? null,
        shortDescription: body.shortDescription ?? null,
        description: body.description,
        client: body.client ?? null,
        campaign: body.campaign ?? null,
        industry: body.industry ?? null,
        year: body.year ?? null,
        role: body.role ?? null,
        duration: body.duration ?? null,
        projectUrl: body.projectUrl ?? null,
        featured: body.featured,
        published: body.published,
        homepageDisplay: body.homepageDisplay,
        sortOrder: body.sortOrder,
        gridSpan: body.gridSpan,
        tone: body.tone,
        coverMediaId: body.coverMediaId ?? null,
        seoTitle: body.seoTitle ?? null,
        seoDescription: body.seoDescription ?? null,
        seoImage: body.seoImage ?? null,
        publishedAt: body.published ? new Date() : null,
        tags: body.tagIds?.length
          ? { create: body.tagIds.map((tagId) => ({ tagId })) }
          : undefined,
        tools: body.toolIds?.length
          ? { create: body.toolIds.map((toolId) => ({ toolId })) }
          : undefined,
      },
      include: {
        category: true,
        coverMedia: true,
        tags: { include: { tag: true } },
        tools: { include: { tool: true } },
      },
    });

    await logAudit(req, "CREATE_PROJECT", "Project", project.id, { title: project.title });
    return created(res, mapProject(project), "Project created successfully");
  })
);

// ── Admin: Update project ──

router.patch(
  "/:id",
  asyncHandler(async (req, res) => {
    const body = updateProjectSchema.parse(req.body);
    const existing = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
    });
    if (!existing) throw new NotFoundError("Project not found");

    let slug = existing.slug;
    if (body.title && body.title !== existing.title) {
      slug = await uniqueSlug(body.title, async (s) => {
        const found = await prisma.project.findFirst({
          where: { slug: s, id: { not: existing.id } },
        });
        return !!found;
      });
      if (slug !== existing.slug) {
        await prisma.slugHistory.create({
          data: { projectId: existing.id, slug: existing.slug },
        });
      }
    }

    const updateData: any = { ...body, slug };
    if (body.tagIds !== undefined) {
      updateData.tags = {
        set: [],
        create: body.tagIds.map((tagId) => ({ tagId })),
      };
    }
    if (body.toolIds !== undefined) {
      updateData.tools = {
        set: [],
        create: body.toolIds.map((toolId) => ({ toolId })),
      };
    }

    if (body.published === true && !existing.published) {
      updateData.publishedAt = new Date();
    } else if (body.published === false) {
      updateData.publishedAt = null;
    }

    const project = await prisma.project.update({
      where: { id: req.params.id },
      data: updateData,
      include: {
        category: true,
        coverMedia: true,
        tags: { include: { tag: true } },
        tools: { include: { tool: true } },
      },
    });

    await logAudit(req, "UPDATE_PROJECT", "Project", project.id, { title: project.title });
    return success(res, mapProject(project), "Project updated successfully");
  })
);

// ── Admin: Delete project (soft delete) ──

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
    });
    if (!project) throw new NotFoundError("Project not found");

    await prisma.project.update({
      where: { id: req.params.id },
      data: { deletedAt: new Date(), published: false },
    });

    await logAudit(req, "DELETE_PROJECT", "Project", project.id, { title: project.title });
    return success(res, null, "Project deleted successfully");
  })
);

// ── Admin: Duplicate project ──

router.post(
  "/:id/duplicate",
  asyncHandler(async (req, res) => {
    const original = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
      include: {
        tags: { include: { tag: true } },
        tools: { include: { tool: true } },
        caseStudy: true,
      },
    });
    if (!original) throw new NotFoundError("Project not found");

    const slug = await uniqueSlug(`${original.title} (copy)`, async (s) => {
      const existing = await prisma.project.findFirst({ where: { slug: s } });
      return !!existing;
    });

    const duplicate = await prisma.project.create({
      data: {
        title: `${original.title} (Copy)`,
        slug,
        categoryId: original.categoryId,
        shortDescription: original.shortDescription,
        description: original.description,
        client: original.client,
        campaign: original.campaign,
        industry: original.industry,
        year: original.year,
        role: original.role,
        duration: original.duration,
        projectUrl: original.projectUrl,
        featured: false,
        published: false,
        homepageDisplay: false,
        sortOrder: original.sortOrder,
        gridSpan: original.gridSpan,
        tone: original.tone,
        seoTitle: original.seoTitle,
        seoDescription: original.seoDescription,
        seoImage: original.seoImage,
        tags: original.tags.length
          ? { create: original.tags.map((pt) => ({ tagId: pt.tagId })) }
          : undefined,
        tools: original.tools.length
          ? { create: original.tools.map((pt) => ({ toolId: pt.toolId })) }
          : undefined,
        caseStudy: original.caseStudy
          ? {
              create: {
                overview: original.caseStudy.overview,
                problem: original.caseStudy.problem,
                research: original.caseStudy.research,
                userPersona: original.caseStudy.userPersona,
                userJourney: original.caseStudy.userJourney,
                wireframes: original.caseStudy.wireframes,
                designProcess: original.caseStudy.designProcess,
                finalDesign: original.caseStudy.finalDesign,
                prototypeUrl: original.caseStudy.prototypeUrl,
                results: original.caseStudy.results,
                lessonsLearned: original.caseStudy.lessonsLearned,
                sections: original.caseStudy.sections,
                sortOrder: original.caseStudy.sortOrder,
                published: false,
              },
            }
          : undefined,
      },
      include: {
        category: true,
        coverMedia: true,
        tags: { include: { tag: true } },
        tools: { include: { tool: true } },
      },
    });

    await logAudit(req, "DUPLICATE_PROJECT", "Project", duplicate.id, {
      originalId: original.id,
      title: duplicate.title,
    });
    return created(res, mapProject(duplicate), "Project duplicated successfully");
  })
);

// ── Admin: Publish project ──

router.post(
  "/:id/publish",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
    });
    if (!project) throw new NotFoundError("Project not found");

    const updated = await prisma.project.update({
      where: { id: req.params.id },
      data: { published: true, publishedAt: new Date() },
      include: { category: true, coverMedia: true, tags: { include: { tag: true } }, tools: { include: { tool: true } } },
    });

    await logAudit(req, "PUBLISH_PROJECT", "Project", project.id, { title: project.title });
    return success(res, mapProject(updated), "Project published successfully");
  })
);

// ── Admin: Unpublish project ──

router.post(
  "/:id/unpublish",
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findFirst({
      where: { id: req.params.id, deletedAt: null },
    });
    if (!project) throw new NotFoundError("Project not found");

    const updated = await prisma.project.update({
      where: { id: req.params.id },
      data: { published: false, publishedAt: null },
      include: { category: true, coverMedia: true, tags: { include: { tag: true } }, tools: { include: { tool: true } } },
    });

    await logAudit(req, "UNPUBLISH_PROJECT", "Project", project.id, { title: project.title });
    return success(res, mapProject(updated), "Project unpublished successfully");
  })
);

// ── Admin: Reorder projects ──

router.post(
  "/reorder",
  asyncHandler(async (req, res) => {
    const body = reorderSchema.parse(req.body);

    await prisma.$transaction(
      body.items.map((item) =>
        prisma.project.update({
          where: { id: item.id },
          data: { sortOrder: item.sortOrder },
        })
      )
    );

    return success(res, null, "Projects reordered successfully");
  })
);

export default router;
