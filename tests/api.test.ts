import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import { createApp } from "./test-app.js";
import { setupTestDb, cleanupTestDb, prisma } from "./setup.js";

let app: Express.Application;

beforeAll(async () => {
  await setupTestDb();
  app = await createApp();
});

afterAll(async () => {
  await prisma.$disconnect();
});

beforeEach(async () => {
  await cleanupTestDb();
});

// ── Helper: login and return access token ──

async function getAuthToken(): Promise<string> {
  const res = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: "test@admin.local", password: "TestPass123!" });
  return res.body.data.accessToken;
}

// ── Auth tests ──

describe("Auth", () => {
  describe("POST /api/v1/auth/login", () => {
    it("should login successfully with valid credentials", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "test@admin.local", password: "TestPass123!" });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.user).toBeDefined();
      expect(res.body.data.user.email).toBe("test@admin.local");
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.user.passwordHash).toBeUndefined();
    });

    it("should fail with invalid password", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "test@admin.local", password: "wrongpassword" });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    });

    it("should fail with non-existent email", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "nobody@nowhere.local", password: "TestPass123!" });

      expect(res.status).toBe(401);
      expect(res.body.success).toBe(false);
    });

    it("should validate email format", async () => {
      const res = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "not-an-email", password: "TestPass123!" });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("GET /api/v1/auth/me", () => {
    it("should return current user with valid token", async () => {
      const token = await getAuthToken();

      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.email).toBe("test@admin.local");
      expect(res.body.data.passwordHash).toBeUndefined();
    });

    it("should reject request without token", async () => {
      const res = await request(app).get("/api/v1/auth/me");

      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    });

    it("should reject request with invalid token", async () => {
      const res = await request(app)
        .get("/api/v1/auth/me")
        .set("Authorization", "Bearer invalidtoken123");

      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/v1/auth/refresh", () => {
    it("should refresh tokens with valid refresh token", async () => {
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "test@admin.local", password: "TestPass123!" });

      const refreshToken = loginRes.body.data.refreshToken;

      const res = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken });

      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
    });

    it("should reject invalid refresh token", async () => {
      const res = await request(app)
        .post("/api/v1/auth/refresh")
        .send({ refreshToken: "invalid-token" });

      expect(res.status).toBe(401);
    });
  });

  describe("POST /api/v1/auth/change-password", () => {
    it("should change password with valid current password", async () => {
      const token = await getAuthToken();

      const res = await request(app)
        .post("/api/v1/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: "TestPass123!", newPassword: "NewPass456!" });

      expect(res.status).toBe(200);

      // Should be able to login with new password
      const newLogin = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "test@admin.local", password: "NewPass456!" });
      expect(newLogin.status).toBe(200);

      // Old password should fail
      const oldLogin = await request(app)
        .post("/api/v1/auth/login")
        .send({ email: "test@admin.local", password: "TestPass123!" });
      expect(oldLogin.status).toBe(401);
    });

    it("should reject change with wrong current password", async () => {
      const token = await getAuthToken();

      const res = await request(app)
        .post("/api/v1/auth/change-password")
        .set("Authorization", `Bearer ${token}`)
        .send({ currentPassword: "wrong", newPassword: "NewPass456!" });

      expect(res.status).toBe(400);
    });
  });
});

// ── Permission tests ──

describe("Permissions", () => {
  it("should reject admin endpoints without auth", async () => {
    const endpoints = [
      { method: "get", path: "/api/v1/admin/projects" },
      { method: "get", path: "/api/v1/admin/categories" },
      { method: "get", path: "/api/v1/admin/media" },
      { method: "get", path: "/api/v1/admin/settings" },
      { method: "get", path: "/api/v1/admin/profile" },
      { method: "get", path: "/api/v1/admin/dashboard" },
      { method: "get", path: "/api/v1/admin/contact-messages" },
    ];

    for (const ep of endpoints) {
      const res = await (request(app) as any)[ep.method](ep.path);
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe("UNAUTHORIZED");
    }
  });

  it("should allow public endpoints without auth", async () => {
    const endpoints = [
      "/api/v1/projects",
      "/api/v1/categories",
      "/api/v1/profile",
      "/api/v1/settings",
      "/api/v1/services",
      "/api/v1/skills",
      "/api/v1/testimonials",
      "/api/v1/design-process",
      "/api/v1/tags",
      "/api/v1/tools",
      "/api/v1/social-links",
    ];

    for (const path of endpoints) {
      const res = await request(app).get(path);
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    }
  });
});

// ── Projects tests ──

describe("Projects", () => {
  it("should list published projects", async () => {
    const res = await request(app).get("/api/v1/projects");

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toBeInstanceOf(Array);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.pagination).toBeDefined();
  });

  it("should support pagination", async () => {
    const res = await request(app).get("/api/v1/projects?page=1&limit=1");

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBe(1);
    expect(res.body.pagination.limit).toBe(1);
  });

  it("should filter by category slug", async () => {
    // The test project is created with a category in cleanup
    const res = await request(app).get("/api/v1/projects?category=test-category");

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
    expect(res.body.data[0].category.slug).toBe("test-category");
  });

  it("should filter featured projects", async () => {
    const res = await request(app).get("/api/v1/projects?featured=true");

    expect(res.status).toBe(200);
    expect(res.body.data.every((p: any) => p.featured === true)).toBe(true);
  });

  it("should search projects", async () => {
    const res = await request(app).get("/api/v1/projects?search=Test");

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it("should get project by slug", async () => {
    const res = await request(app).get("/api/v1/projects/test-project");

    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe("test-project");
    expect(res.body.data.title).toBe("Test Project");
    expect(res.body.data.media).toBeDefined();
    expect(res.body.data.related).toBeDefined();
  });

  it("should return 404 for non-existent slug", async () => {
    const res = await request(app).get("/api/v1/projects/non-existent");

    expect(res.status).toBe(404);
  });
});

// ── Admin Projects tests ──

describe("Admin Projects", () => {
  it("should create a project", async () => {
    const token = await getAuthToken();

    const res = await request(app)
      .post("/api/v1/admin/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "New Test Project",
        description: "Created by test",
        published: true,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.title).toBe("New Test Project");
    expect(res.body.data.slug).toBe("new-test-project");
    expect(res.body.data.published).toBe(true);
  });

  it("should update a project", async () => {
    const token = await getAuthToken();

    const createRes = await request(app)
      .post("/api/v1/admin/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Update Me", description: "Before update" });

    expect(createRes.status).toBe(201);
    const id = createRes.body.data.id;

    const res = await request(app)
      .patch(`/api/v1/admin/projects/${id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ description: "After update", featured: true });

    expect(res.status).toBe(200);
    expect(res.body.data.description).toBe("After update");
    expect(res.body.data.featured).toBe(true);
  });

  it("should delete a project (soft delete)", async () => {
    const token = await getAuthToken();

    const createRes = await request(app)
      .post("/api/v1/admin/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Delete Me" });

    expect(createRes.status).toBe(201);
    const id = createRes.body.data.id;

    const res = await request(app)
      .delete(`/api/v1/admin/projects/${id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);

    // Should not appear in public list
    const publicRes = await request(app).get("/api/v1/projects");
    expect(publicRes.body.data.find((p: any) => p.id === id)).toBeUndefined();
  });

  it("should publish and unpublish a project", async () => {
    const token = await getAuthToken();

    const createRes = await request(app)
      .post("/api/v1/admin/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Publish Me", published: false });

    expect(createRes.status).toBe(201);
    const id = createRes.body.data.id;

    // Publish
    const pubRes = await request(app)
      .post(`/api/v1/admin/projects/${id}/publish`)
      .set("Authorization", `Bearer ${token}`);
    expect(pubRes.status).toBe(200);
    expect(pubRes.body.data.published).toBe(true);

    // Unpublish
    const unpubRes = await request(app)
      .post(`/api/v1/admin/projects/${id}/unpublish`)
      .set("Authorization", `Bearer ${token}`);
    expect(unpubRes.status).toBe(200);
    expect(unpubRes.body.data.published).toBe(false);
  });

  it("should duplicate a project", async () => {
    const token = await getAuthToken();

    const createRes = await request(app)
      .post("/api/v1/admin/projects")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Duplicate Me", published: true, featured: true });

    expect(createRes.status).toBe(201);
    const id = createRes.body.data.id;

    const res = await request(app)
      .post(`/api/v1/admin/projects/${id}/duplicate`)
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(201);
    expect(res.body.data.title).toContain("Copy");
    expect(res.body.data.published).toBe(false);
    expect(res.body.data.featured).toBe(false);
    expect(res.body.data.slug).not.toBe(createRes.body.data.slug);
  });
});

// ── Categories tests ──

describe("Categories", () => {
  it("should list published categories", async () => {
    const res = await request(app).get("/api/v1/categories");

    expect(res.status).toBe(200);
    expect(res.body.data.length).toBeGreaterThan(0);
  });

  it("should get category by slug", async () => {
    const res = await request(app).get("/api/v1/categories/test-category");

    expect(res.status).toBe(200);
    expect(res.body.data.slug).toBe("test-category");
  });

  it("should create category as admin", async () => {
    const token = await getAuthToken();

    const res = await request(app)
      .post("/api/v1/admin/categories")
      .set("Authorization", `Bearer ${token}`)
      .send({ name: "New Category", description: "Test" });

    expect(res.status).toBe(201);
    expect(res.body.data.slug).toBe("new-category");
  });
});

// ── Contact tests ──

describe("Contact", () => {
  it("should submit contact form", async () => {
    const res = await request(app)
      .post("/api/v1/contact")
      .send({
        name: "John Doe",
        email: "john@example.com",
        subject: "Project Inquiry",
        message: "I would like to discuss a design project with you.",
      });

    expect(res.status).toBe(200);
    expect(res.body.data.id).toBeDefined();
  });

  it("should validate contact form", async () => {
    const res = await request(app)
      .post("/api/v1/contact")
      .send({
        name: "John",
        email: "not-an-email",
        message: "short",
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("should require message length >= 10", async () => {
    const res = await request(app)
      .post("/api/v1/contact")
      .send({
        name: "John",
        email: "john@example.com",
        message: "too short",
      });

    expect(res.status).toBe(400);
  });
});

// ── Health check ──

describe("Health", () => {
  it("should return health status", async () => {
    const res = await request(app).get("/health");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.database).toBe("connected");
  });
});
