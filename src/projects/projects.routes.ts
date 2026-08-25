import { Router } from "express";
import { prisma } from "../database/prisma.js";
import { asyncHandler } from "../common/async-handler.js";
import { success, successWithPagination, parsePagination, paginationMeta } from "../common/response.js";
import { NotFoundError } from "../common/errors.js";
import { mapProject } from "./project.helpers.js";

const router = Router();

// ── Public: List projects with filtering, search, pagination ──

/**
 * @openapi
 * /projects:
 *   get:
 *     tags: [Projects]
 *     summary: List published projects
 *     description: Returns paginated published projects with optional filtering, search, and sorting.
 *     parameters:
 *       - { name: page, in: query, schema: { type: integer, default: 1 } }
 *       - { name: limit, in: query, schema: { type: integer, default: 20, maximum: 100 } }
 *       - { name: category, in: query, schema: { type: string }, description: "Filter by category slug" }
 *       - { name: featured, in: query, schema: { type: string, enum: [true, false] } }
 *       - { name: tag, in: query, schema: { type: string }, description: "Filter by tag slug" }
 *       - { name: search, in: query, schema: { type: string }, description: "Search title, description, client, tags, tools" }
 *       - { name: sort, in: query, schema: { type: string, enum: [latest, oldest, order], default: latest } }
 *     responses:
 *       200:
 *         description: Paginated list of projects
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success: { type: boolean }
 *                 data: { type: array, items: { type: object } }
 *                 pagination: { type: object }
 */
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { page, limit, skip } = parsePagination(req.query as any);

    const where: any = { published: true, deletedAt: null };

    if (req.query.category) {
      where.category = { slug: req.query.category as string };
    }
    if (req.query.featured === "true") {
      where.featured = true;
    }
    if (req.query.tag) {
      where.tags = { some: { tag: { slug: req.query.tag as string } } };
    }
    if (req.query.tool) {
      where.tools = { some: { tool: { name: req.query.tool as string } } };
    }
    if (req.query.year) {
      where.year = req.query.year as string;
    }
    if (req.query.industry) {
      where.industry = req.query.industry as string;
    }
    if (req.query.search) {
      const term = req.query.search as string;
      where.OR = [
        { title: { contains: term } },
        { description: { contains: term } },
        { client: { contains: term } },
        { industry: { contains: term } },
        { tags: { some: { tag: { name: { contains: term } } } } },
        { tools: { some: { tool: { name: { contains: term } } } } },
      ];
    }

    const sort = (req.query.sort as string) ?? "latest";
    const orderBy: any =
      sort === "order"
        ? { sortOrder: "asc" }
        : sort === "oldest"
          ? { createdAt: "asc" }
          : { createdAt: "desc" };

    const [total, projects] = await Promise.all([
      prisma.project.count({ where }),
      prisma.project.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          category: true,
          coverMedia: true,
          tags: { include: { tag: true } },
          tools: { include: { tool: true } },
        },
      }),
    ]);

    return successWithPagination(
      res,
      projects.map(mapProject),
      paginationMeta(page, limit, total)
    );
  })
);

// ── Public: Get project by slug (with media, case study, related) ──

/**
 * @openapi
 * /projects/{slug}:
 *   get:
 *     tags: [Projects]
 *     summary: Get project by slug
 *     description: Returns full project detail including media, case study, and related projects.
 *     parameters:
 *       - { name: slug, in: path, required: true, schema: { type: string } }
 *     responses:
 *       200: { description: Project detail }
 *       404: { description: Project not found }
 */
router.get(
  "/:slug",
  asyncHandler(async (req, res) => {
    const slug = req.params.slug as string;

    // Check slug history for redirects
    const history = await prisma.slugHistory.findFirst({
      where: { slug },
      include: { project: true },
    });

    let project: any = null;

    if (history?.project && history.project.deletedAt === null) {
      project = await prisma.project.findFirst({
        where: { id: history.project.id, deletedAt: null },
        include: {
          category: true,
          coverMedia: true,
          media: {
            where: { published: true },
            orderBy: { sortOrder: "asc" },
          },
          caseStudy: true,
          tags: { include: { tag: true } },
          tools: { include: { tool: true } },
        },
      });
    } else {
      project = await prisma.project.findFirst({
        where: { slug, deletedAt: null },
        include: {
          category: true,
          coverMedia: true,
          media: {
            where: { published: true },
            orderBy: { sortOrder: "asc" },
          },
          caseStudy: true,
          tags: { include: { tag: true } },
          tools: { include: { tool: true } },
        },
      });
    }

    if (!project || (!project.published && !req.user)) {
      throw new NotFoundError("Project not found");
    }

    // Related projects (same category or shared tags, excluding current)
    const relatedTagIds = project.tags?.map((pt: any) => pt.tagId) ?? [];
    const related = await prisma.project.findMany({
      where: {
        id: { not: project.id },
        published: true,
        deletedAt: null,
        OR: [
          { categoryId: project.categoryId },
          { tags: { some: { tagId: { in: relatedTagIds } } } },
          { industry: project.industry ?? undefined },
        ],
      },
      take: 4,
      orderBy: { sortOrder: "asc" },
      include: {
        category: true,
        coverMedia: true,
      },
    });

    const result = {
      ...mapProject(project),
      media: project.media?.map((m: any) => ({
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
      })),
      caseStudy: project.caseStudy
        ? {
          ...project.caseStudy,
          sections: JSON.parse(project.caseStudy.sections || "[]"),
        }
        : null,
      related: related.map(mapProject),
    };

    return success(res, result);
  })
);

export default router;
