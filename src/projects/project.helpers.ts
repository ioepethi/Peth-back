// Shared helpers and schemas for projects module

import { z } from "zod";

export const createProjectSchema = z.object({
  title: z.string().min(1).max(200),
  categoryId: z.string().uuid().optional().nullable(),
  shortDescription: z.string().max(300).optional().nullable(),
  description: z.string().default(""),
  client: z.string().optional().nullable(),
  campaign: z.string().optional().nullable(),
  industry: z.string().optional().nullable(),
  year: z.string().optional().nullable(),
  role: z.string().optional().nullable(),
  duration: z.string().optional().nullable(),
  projectUrl: z.string().url().optional().nullable(),
  featured: z.boolean().default(false),
  published: z.boolean().default(false),
  homepageDisplay: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
  gridSpan: z.enum(["large", "wide", "tall", "normal"]).default("normal"),
  tone: z.number().min(0).max(1).default(0.5),
  coverMediaId: z.string().uuid().optional().nullable(),
  seoTitle: z.string().optional().nullable(),
  seoDescription: z.string().optional().nullable(),
  seoImage: z.string().url().optional().nullable(),
  tagIds: z.array(z.string().uuid()).optional(),
  toolIds: z.array(z.string().uuid()).optional(),
});

export const updateProjectSchema = createProjectSchema.partial();

export const reorderSchema = z.object({
  items: z.array(z.object({ id: z.string().uuid(), sortOrder: z.number().int() })),
});

// Map a Prisma project to the frontend-friendly shape
export function mapProject(p: any) {
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    category: p.category
      ? { id: p.category.id, name: p.category.name, slug: p.category.slug }
      : null,
    categoryId: p.categoryId,
    shortDescription: p.shortDescription,
    description: p.description,
    client: p.client,
    campaign: p.campaign,
    industry: p.industry,
    year: p.year,
    role: p.role,
    duration: p.duration,
    projectUrl: p.projectUrl,
    featured: p.featured,
    published: p.published,
    homepageDisplay: p.homepageDisplay,
    sortOrder: p.sortOrder,
    gridSpan: p.gridSpan,
    tone: p.tone,
    coverMedia: p.coverMedia
      ? {
          id: p.coverMedia.id,
          url: p.coverMedia.url,
          thumbnailUrl: p.coverMedia.thumbnailUrl,
          type: p.coverMedia.type,
          altText: p.coverMedia.altText,
        }
      : null,
    coverMediaId: p.coverMediaId,
    tags: (p.tags ?? []).map((pt: any) => ({
      id: pt.tag.id,
      name: pt.tag.name,
      slug: pt.tag.slug,
    })),
    tools: (p.tools ?? []).map((pt: any) => ({
      id: pt.tool.id,
      name: pt.tool.name,
      icon: pt.tool.icon,
    })),
    seoTitle: p.seoTitle,
    seoDescription: p.seoDescription,
    seoImage: p.seoImage,
    publishedAt: p.publishedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}
