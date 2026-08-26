import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { exec } from "child_process";
import { promisify } from "util";

const execAsync = promisify(exec);

// Use a separate test database
const TEST_DB_URL = "file:./test.db";

// Set environment variables for tests BEFORE importing app
process.env.NODE_ENV = "test";
process.env.PORT = "4099";
process.env.DATABASE_URL = TEST_DB_URL;
process.env.JWT_ACCESS_SECRET = "test-access-secret";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret";
process.env.JWT_ACCESS_EXPIRES = "15m";
process.env.JWT_REFRESH_EXPIRES = "7d";
process.env.FRONTEND_URL = "http://localhost:3000";
process.env.STORAGE_PROVIDER = "local";
process.env.STORAGE_LOCAL_DIR = "uploads-test";
process.env.STORAGE_PUBLIC_BASE_URL = "http://localhost:4099/uploads-test";
process.env.RATE_LIMIT_WINDOW_MS = "900000";
process.env.RATE_LIMIT_MAX = "1000";
process.env.LOGIN_RATE_LIMIT_MAX = "100";
process.env.CONTACT_RATE_LIMIT_MAX = "100";
process.env.MAX_FILE_SIZE_MB = "25";

// ── Test database setup ──

const prisma = new PrismaClient({
  datasources: { db: { url: TEST_DB_URL } },
});

let isSetup = false;

export async function setupTestDb() {
  if (isSetup) return;

  // Push schema to test database
  await execAsync("npx prisma db push --force-reset --skip-generate", {
    env: { ...process.env, DATABASE_URL: TEST_DB_URL },
    cwd: process.cwd(),
  });

  // Create test admin user
  const passwordHash = await bcrypt.hash("TestPass123!", 10);
  await prisma.user.create({
    data: {
      name: "Test Admin",
      email: "test@admin.local",
      passwordHash,
      role: "ADMIN",
      isActive: true,
    },
  });

  // Create a test category
  await prisma.category.create({
    data: {
      name: "Test Category",
      slug: "test-category",
      description: "A test category",
      published: true,
      sortOrder: 0,
    },
  });

  // Create a test project (linked to category)
  const cat = await prisma.category.findFirst({ where: { slug: "test-category" } });
  await prisma.project.create({
    data: {
      title: "Test Project",
      slug: "test-project",
      categoryId: cat?.id ?? null,
      description: "A test project for testing",
      client: "Test Client",
      year: "2025",
      role: "Designer",
      featured: true,
      published: true,
      sortOrder: 0,
      gridSpan: "normal",
      tone: 0.5,
      publishedAt: new Date(),
    },
  });

  // Create profile singleton
  await prisma.profile.create({
    data: { id: "profile-singleton", name: "Test Designer" },
  });

  // Create settings singleton
  await prisma.settings.create({
    data: { id: "settings-singleton", siteTitle: "Test Portfolio" },
  });

  isSetup = true;
}

export async function cleanupTestDb() {
  // Clear all tables between tests (order matters for FK constraints)
  await prisma.auditLog.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.contactMessage.deleteMany();
  await prisma.slugHistory.deleteMany();
  await prisma.projectTag.deleteMany();
  await prisma.projectTool.deleteMany();
  await prisma.media.deleteMany();
  await prisma.caseStudy.deleteMany();
  await prisma.project.deleteMany();
  await prisma.category.deleteMany();
  await prisma.tag.deleteMany();
  await prisma.tool.deleteMany();
  await prisma.skill.deleteMany();
  await prisma.service.deleteMany();
  await prisma.testimonial.deleteMany();
  await prisma.designProcessStep.deleteMany();
  await prisma.socialLink.deleteMany();
  await prisma.profile.deleteMany();
  await prisma.settings.deleteMany();
  await prisma.user.deleteMany();

  // Re-create base data
  const passwordHash = await bcrypt.hash("TestPass123!", 10);
  await prisma.user.create({
    data: {
      name: "Test Admin",
      email: "test@admin.local",
      passwordHash,
      role: "ADMIN",
      isActive: true,
    },
  });

  await prisma.category.create({
    data: {
      name: "Test Category",
      slug: "test-category",
      description: "A test category",
      published: true,
      sortOrder: 0,
    },
  });

  const cat = await prisma.category.findFirst({ where: { slug: "test-category" } });

  await prisma.project.create({
    data: {
      title: "Test Project",
      slug: "test-project",
      categoryId: cat?.id ?? null,
      description: "A test project for testing",
      client: "Test Client",
      year: "2025",
      role: "Designer",
      featured: true,
      published: true,
      sortOrder: 0,
      gridSpan: "normal",
      tone: 0.5,
      publishedAt: new Date(),
    },
  });

  await prisma.profile.create({
    data: { id: "profile-singleton", name: "Test Designer" },
  });

  await prisma.settings.create({
    data: { id: "settings-singleton", siteTitle: "Test Portfolio" },
  });
}

export { prisma };
