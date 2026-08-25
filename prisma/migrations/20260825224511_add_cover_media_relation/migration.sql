-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Project" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "categoryId" TEXT,
    "shortDescription" TEXT,
    "description" TEXT NOT NULL DEFAULT '',
    "client" TEXT,
    "campaign" TEXT,
    "industry" TEXT,
    "year" TEXT,
    "role" TEXT,
    "duration" TEXT,
    "projectUrl" TEXT,
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "published" BOOLEAN NOT NULL DEFAULT false,
    "homepageDisplay" BOOLEAN NOT NULL DEFAULT false,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "gridSpan" TEXT NOT NULL DEFAULT 'normal',
    "tone" REAL NOT NULL DEFAULT 0.5,
    "coverMediaId" TEXT,
    "seoTitle" TEXT,
    "seoDescription" TEXT,
    "seoImage" TEXT,
    "publishedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    "deletedAt" DATETIME,
    CONSTRAINT "Project_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "Category" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "Project_coverMediaId_fkey" FOREIGN KEY ("coverMediaId") REFERENCES "Media" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Project" ("campaign", "categoryId", "client", "coverMediaId", "createdAt", "deletedAt", "description", "duration", "featured", "gridSpan", "homepageDisplay", "id", "industry", "projectUrl", "published", "publishedAt", "role", "seoDescription", "seoImage", "seoTitle", "shortDescription", "slug", "sortOrder", "title", "tone", "updatedAt", "year") SELECT "campaign", "categoryId", "client", "coverMediaId", "createdAt", "deletedAt", "description", "duration", "featured", "gridSpan", "homepageDisplay", "id", "industry", "projectUrl", "published", "publishedAt", "role", "seoDescription", "seoImage", "seoTitle", "shortDescription", "slug", "sortOrder", "title", "tone", "updatedAt", "year" FROM "Project";
DROP TABLE "Project";
ALTER TABLE "new_Project" RENAME TO "Project";
CREATE UNIQUE INDEX "Project_slug_key" ON "Project"("slug");
CREATE INDEX "Project_slug_idx" ON "Project"("slug");
CREATE INDEX "Project_published_idx" ON "Project"("published");
CREATE INDEX "Project_featured_idx" ON "Project"("featured");
CREATE INDEX "Project_categoryId_idx" ON "Project"("categoryId");
CREATE INDEX "Project_year_idx" ON "Project"("year");
CREATE INDEX "Project_createdAt_idx" ON "Project"("createdAt");
CREATE INDEX "Project_sortOrder_idx" ON "Project"("sortOrder");
CREATE INDEX "Project_homepageDisplay_idx" ON "Project"("homepageDisplay");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
