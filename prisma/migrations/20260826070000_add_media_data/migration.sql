-- CreateTable
CREATE TABLE IF NOT EXISTS "MediaData" (
    "mediaId" TEXT NOT NULL,
    "data" TEXT NOT NULL,
    PRIMARY KEY ("mediaId"),
    CONSTRAINT "MediaData_mediaId_fkey" FOREIGN KEY ("mediaId") REFERENCES "Media" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
