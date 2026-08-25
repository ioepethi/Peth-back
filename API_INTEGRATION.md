# API Integration Guide — Connecting the Peth Frontend

This document explains how to connect the existing Next.js frontend ("Peth") to this backend API.

## Quick Start

1. **Set the API base URL** in your frontend:
   ```
   API_BASE_URL=http://localhost:4000/api/v1
   ```

2. **Fetch data from public endpoints** — no authentication required for public content.

3. **Use the admin endpoints** for the back-office dashboard — authentication required.

## API Base URL

All endpoints are prefixed with `/api/v1`.

```
Base URL: http://localhost:4000/api/v1
Swagger:  http://localhost:4000/api/docs
```

## Response Format

All responses follow a consistent JSON structure:

### Success

```json
{
  "success": true,
  "data": { ... },
  "message": "Optional message"
}
```

### Success with pagination

```json
{
  "success": true,
  "data": [ ... ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 100,
    "totalPages": 5
  }
}
```

### Error

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Invalid project data",
    "fields": { "title": "Title is required" }
  }
}
```

### Error codes

| Code | HTTP Status | Description |
|------|-------------|-------------|
| `VALIDATION_ERROR` | 400 | Request validation failed |
| `UNAUTHORIZED` | 401 | Authentication required or invalid |
| `FORBIDDEN` | 403 | Insufficient permissions |
| `NOT_FOUND` | 404 | Resource not found |
| `CONFLICT` | 409 | Resource conflict (e.g., delete category with projects) |
| `FILE_TOO_LARGE` | 413 | Upload exceeds size limit |
| `INVALID_FILE_TYPE` | 415 | Upload type not allowed |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_SERVER_ERROR` | 500 | Unexpected server error |

---

## Public Endpoints (No Auth Required)

### Profile

```
GET /api/v1/profile
```

Returns the designer's profile information. This replaces the hardcoded `site` object in `src/data/site.ts`.

**Response shape** (matches the frontend's `site` object):

```json
{
  "success": true,
  "data": {
    "name": "[YOUR NAME]",
    "shortName": "Peth",
    "role": "Graphic Designer",
    "roleExtended": "Graphic Designer & Web UI/UX Designer",
    "intro": "Creative Graphic Designer...",
    "tagline": "I turn your ideas into clean, on-brand designs.",
    "bio": "A detail-oriented and versatile graphic designer...",
    "philosophy": "Good design isn't only about looking beautiful...",
    "location": "[YOUR LOCATION]",
    "email": "[YOUR EMAIL]",
    "phone": "[YOUR PHONE]",
    "experienceYears": "3",
    "projectCount": "80",
    "social": {
      "linkedin": "https://linkedin.com/...",
      "behance": "https://behance.net/...",
      "instagram": "https://instagram.com/...",
      "dribbble": "https://dribbble.com/..."
    },
    "cvUrl": "https://cdn.example.com/cv.pdf",
    "profileImageUrl": "https://cdn.example.com/profile.jpg",
    "availabilityStatus": "available",
    "navLinks": [
      { "label": "Home", "href": "#home" },
      { "label": "About", "href": "#about" },
      { "label": "Work", "href": "#work" },
      { "label": "UI-UX", "href": "#ui-ux" },
      { "label": "Contact", "href": "#contact" }
    ]
  }
}
```

### Social Links

```
GET /api/v1/social-links
```

Returns published social links sorted by `sortOrder`.

### Categories

```
GET /api/v1/categories
GET /api/v1/categories/:slug
```

Returns published categories with project counts.

### Projects

```
GET /api/v1/projects
```

**Query parameters:**

| Param | Type | Description |
|-------|------|-------------|
| `page` | int | Page number (default: 1) |
| `limit` | int | Items per page (default: 20, max: 100) |
| `category` | string | Filter by category slug (e.g., `poster`) |
| `featured` | bool | Filter featured projects (`true`/`false`) |
| `tag` | string | Filter by tag slug |
| `tool` | string | Filter by tool name |
| `year` | string | Filter by year |
| `industry` | string | Filter by industry |
| `search` | string | Search title, description, client, tags, tools |
| `sort` | string | `latest` (default), `oldest`, `order` |

**Response:**

```json
{
  "success": true,
  "data": [
    {
      "id": "uuid",
      "slug": "restaurant-menu-collection",
      "title": "Restaurant Menu Collection",
      "category": {
        "id": "uuid",
        "name": "Menu Design",
        "slug": "menu-design"
      },
      "description": "...",
      "client": "Olive & Ash",
      "year": "2025",
      "role": "Editorial / Menu Design",
      "featured": true,
      "published": true,
      "gridSpan": "wide",
      "tone": 0.45,
      "coverMedia": {
        "id": "uuid",
        "url": "https://cdn.example.com/cover.webp",
        "thumbnailUrl": "https://cdn.example.com/thumb.webp",
        "type": "IMAGE",
        "altText": "Restaurant menu design"
      },
      "tags": [
        { "id": "uuid", "name": "Restaurant", "slug": "restaurant" }
      ],
      "tools": [
        { "id": "uuid", "name": "InDesign", "icon": null }
      ]
    }
  ],
  "pagination": {
    "page": 1,
    "limit": 20,
    "total": 18,
    "totalPages": 1
  }
}
```

### Project Detail

```
GET /api/v1/projects/:slug
```

Returns full project detail including:
- All published media (images, videos)
- Case study (if exists, with structured sections)
- Related projects (same category / shared tags)
- SEO metadata

### Other Public Endpoints

```
GET /api/v1/services          — Services list
GET /api/v1/skills            — Skills/tools list
GET /api/v1/testimonials      — Testimonials list
GET /api/v1/design-process    — Design process steps
GET /api/v1/tags              — All tags
GET /api/v1/tools             — All published tools
GET /api/v1/settings          — Website settings (SEO, footer, etc.)
```

### Contact Form

```
POST /api/v1/contact
```

```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "subject": "Project Inquiry",
  "message": "I would like to discuss a design project."
}
```

Rate limited. Honeypot spam protection (include a `website` field that must be empty).

---

## Admin Endpoints (Auth Required)

### Authentication

```bash
# Login
curl -X POST http://localhost:4000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@peth-portfolio.local","password":"ChangeMe123!"}'
```

Response:
```json
{
  "success": true,
  "data": {
    "user": { "id": "...", "name": "...", "email": "...", "role": "ADMIN" },
    "accessToken": "eyJ...",
    "refreshToken": "eyJ..."
  }
}
```

Use the access token for all admin requests:
```bash
curl -H "Authorization: Bearer <accessToken>" http://localhost:4000/api/v1/admin/projects
```

### Admin Endpoints Summary

All admin endpoints are under `/api/v1/admin/` and require `Authorization: Bearer <token>`.

```
# Projects
GET    /api/v1/admin/projects
POST   /api/v1/admin/projects
GET    /api/v1/admin/projects/:id
PATCH  /api/v1/admin/projects/:id
DELETE /api/v1/admin/projects/:id
POST   /api/v1/admin/projects/:id/duplicate
POST   /api/v1/admin/projects/:id/publish
POST   /api/v1/admin/projects/:id/unpublish
POST   /api/v1/admin/projects/reorder

# Media
POST   /api/v1/admin/media/upload       (multipart/form-data, field: "files")
GET    /api/v1/admin/media
GET    /api/v1/admin/media/:id
PATCH  /api/v1/admin/media/:id
DELETE /api/v1/admin/media/:id
POST   /api/v1/admin/media/reorder
POST   /api/v1/admin/media/:id/set-cover

# Categories
GET    /api/v1/admin/categories
POST   /api/v1/admin/categories
PATCH  /api/v1/admin/categories/:id
DELETE /api/v1/admin/categories/:id
POST   /api/v1/admin/categories/reorder

# Profile
GET    /api/v1/admin/profile
PATCH  /api/v1/admin/profile

# Social Links
GET    /api/v1/admin/social-links
POST   /api/v1/admin/social-links
PATCH  /api/v1/admin/social-links/:id
DELETE /api/v1/admin/social-links/:id
POST   /api/v1/admin/social-links/reorder

# Services
GET    /api/v1/admin/services
POST   /api/v1/admin/services
PATCH  /api/v1/admin/services/:id
DELETE /api/v1/admin/services/:id
POST   /api/v1/admin/services/reorder

# Skills
GET    /api/v1/admin/skills
POST   /api/v1/admin/skills
PATCH  /api/v1/admin/skills/:id
DELETE /api/v1/admin/skills/:id
POST   /api/v1/admin/skills/reorder

# Testimonials
GET    /api/v1/admin/testimonials
POST   /api/v1/admin/testimonials
PATCH  /api/v1/admin/testimonials/:id
DELETE /api/v1/admin/testimonials/:id
POST   /api/v1/admin/testimonials/reorder

# Design Process
GET    /api/v1/admin/design-process
POST   /api/v1/admin/design-process
PATCH  /api/v1/admin/design-process/:id
DELETE /api/v1/admin/design-process/:id
POST   /api/v1/admin/design-process/reorder

# Tags
GET    /api/v1/admin/tags
POST   /api/v1/admin/tags
PATCH  /api/v1/admin/tags/:id
DELETE /api/v1/admin/tags/:id

# Tools
GET    /api/v1/admin/tools
POST   /api/v1/admin/tools
PATCH  /api/v1/admin/tools/:id
DELETE /api/v1/admin/tools/:id
POST   /api/v1/admin/tools/reorder

# Settings
GET    /api/v1/admin/settings
PATCH  /api/v1/admin/settings

# Dashboard
GET    /api/v1/admin/dashboard

# Contact Messages
GET    /api/v1/admin/contact-messages
GET    /api/v1/admin/contact-messages/:id
PATCH  /api/v1/admin/contact-messages/:id
DELETE /api/v1/admin/contact-messages/:id

# Audit Log
GET    /api/v1/admin/audit

# Auth
POST   /api/v1/auth/login
POST   /api/v1/auth/logout
POST   /api/v1/auth/refresh
GET    /api/v1/auth/me
POST   /api/v1/auth/change-password
```

---

## File Upload Example

```bash
# Upload images to a project
curl -X POST http://localhost:4000/api/v1/admin/media/upload \
  -H "Authorization: Bearer <token>" \
  -F "files=@/path/to/image1.jpg" \
  -F "files=@/path/to/image2.png" \
  -F "projectId=<project-uuid>"
```

**Allowed file types:**
- Images: JPG, PNG, WebP, AVIF, GIF, SVG
- Video: MP4, WebM, MOV
- Documents: PDF

**Max file size:** 25MB (configurable via `MAX_FILE_SIZE_MB`)

Images automatically get a WebP thumbnail generated (400x400, inside fit).

---

## Frontend Integration: Replacing `src/data/site.ts` and `src/data/projects.ts`

The frontend currently reads from hardcoded TypeScript files. To connect to the API:

### 1. Replace `src/data/site.ts` with API calls

```typescript
// src/lib/api.ts
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";

export async function fetchProfile() {
  const res = await fetch(`${API_BASE}/profile`);
  const json = await res.json();
  return json.data; // matches the `site` object shape
}

export async function fetchServices() {
  const res = await fetch(`${API_BASE}/services`);
  const json = await res.json();
  return json.data; // [{ number, title, description, ... }]
}

export async function fetchSkills() {
  const res = await fetch(`${API_BASE}/skills`);
  const json = await res.json();
  return json.data; // [{ name, ... }]
}

export async function fetchTestimonials() {
  const res = await fetch(`${API_BASE}/testimonials`);
  const json = await res.json();
  return json.data; // [{ clientName, position, testimonial, ... }]
}

export async function fetchDesignProcess() {
  const res = await fetch(`${API_BASE}/design-process`);
  const json = await res.json();
  return json.data; // [{ number, title, description, ... }]
}
```

### 2. Replace `src/data/projects.ts` with API calls

```typescript
export async function fetchProjects(params?: {
  category?: string;
  featured?: boolean;
  search?: string;
  page?: number;
  limit?: number;
}) {
  const query = new URLSearchParams();
  if (params?.category) query.set("category", params.category);
  if (params?.featured) query.set("featured", "true");
  if (params?.search) query.set("search", params.search);
  if (params?.page) query.set("page", String(params.page));
  if (params?.limit) query.set("limit", String(params.limit));

  const res = await fetch(`${API_BASE}/projects?${query}`);
  const json = await res.json();
  return json; // { data: [...], pagination: {...} }
}

export async function fetchProjectBySlug(slug: string) {
  const res = await fetch(`${API_BASE}/projects/${slug}`);
  if (!res.ok) return null;
  const json = await res.json();
  return json.data; // full project with media, caseStudy, related
}

export async function fetchCategories() {
  const res = await fetch(`${API_BASE}/categories`);
  const json = await res.json();
  return json.data; // [{ id, name, slug, ... }]
}
```

### 3. Update components to use async data fetching

Since the frontend uses Next.js App Router, convert components to async server components or use client-side fetching with `useEffect`/`SWR`/`React Query`.

### 4. Contact form

```typescript
export async function submitContact(data: {
  name: string;
  email: string;
  subject?: string;
  message: string;
}) {
  const res = await fetch(`${API_BASE}/contact`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  return res.json();
}
```

### 5. Set environment variable

In the frontend `.env.local`:
```
NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1
```

---

## CORS

The backend allows requests from the configured `FRONTEND_URL`. Set this in `.env`:

```env
FRONTEND_URL=http://localhost:3000
```

For production, set it to your deployed frontend URL. Multiple origins can be comma-separated.

---

## Key Notes

1. **Public endpoints** return only published content — drafts are never exposed.
2. **Admin endpoints** require a valid JWT access token with ADMIN role.
3. **Media URLs** are absolute URLs pointing to the storage provider (local or CDN).
4. **Slugs** are unique and URL-friendly. Old slugs are preserved in slug history for redirects.
5. **Pagination** is enforced with a max limit of 100 to prevent abuse.
6. **Rate limiting** protects login (10 attempts/window), contact form (5/window), and global API (300/window).
7. **The frontend never needs to know** the backend uses PostgreSQL, Prisma, S3, or Express — it only interacts with the documented JSON API.
