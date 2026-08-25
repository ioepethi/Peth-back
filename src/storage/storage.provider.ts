import { config } from "../config/env.js";

export interface UploadResult {
  storageKey: string;
  url: string;
  thumbnailUrl?: string;
  width?: number;
  height?: number;
  fileSize: number;
  mimeType: string;
  originalFilename: string;
}

export interface StorageProvider {
  save(
    file: Buffer,
    filename: string,
    mimeType: string,
    options?: { generateThumbnail?: boolean }
  ): Promise<UploadResult>;
  delete(storageKey: string): Promise<void>;
  getPublicUrl(storageKey: string): string;
}

// ── Factory ──

export function createStorageProvider(): StorageProvider {
  const provider = config.storage.provider.toLowerCase();
  switch (provider) {
    case "local":
      return new LocalStorageProvider();
    case "s3":
    case "r2":
    case "cloudinary":
      // S3-compatible providers can be added here.
      // For now, fall back to local storage with a warning.
      console.warn(
        `[STORAGE] Provider "${provider}" not yet implemented — falling back to local storage. ` +
          "Implement S3/R2/Cloudinary integration by adding the provider class here."
      );
      return new LocalStorageProvider();
    default:
      return new LocalStorageProvider();
  }
}

// ── Local filesystem provider ──

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import sharp from "sharp";
import { v4 as uuidv4 } from "uuid";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

class LocalStorageProvider implements StorageProvider {
  private baseDir: string;
  private publicBaseUrl: string;

  constructor() {
    this.baseDir = path.resolve(__dirname, "../../../", config.storage.localDir);
    this.publicBaseUrl = config.storage.publicBaseUrl;
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async save(
    file: Buffer,
    filename: string,
    mimeType: string,
    options?: { generateThumbnail?: boolean }
  ): Promise<UploadResult> {
    const ext = path.extname(filename) || mimeToExt(mimeType);
    const id = uuidv4();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, "0");
    const subdir = `${year}/${month}`;
    const fullSubdir = path.join(this.baseDir, subdir);
    if (!fs.existsSync(fullSubdir)) {
      fs.mkdirSync(fullSubdir, { recursive: true });
    }

    const baseName = `${id}${ext}`;
    const storageKey = `${subdir}/${baseName}`;
    const fullPath = path.join(this.baseDir, storageKey);
    fs.writeFileSync(fullPath, file);

    const url = this.getPublicUrl(storageKey);
    let thumbnailUrl: string | undefined;
    let width: number | undefined;
    let height: number | undefined;

    const isImage = mimeType.startsWith("image/");
    if (isImage) {
      try {
        const metadata = await sharp(file).metadata();
        width = metadata.width;
        height = metadata.height;
      } catch {
        // Not a valid image or unsupported format
      }

      if (options?.generateThumbnail !== false && isImage) {
        try {
          const thumbName = `${id}_thumb.webp`;
          const thumbKey = `${subdir}/${thumbName}`;
          const thumbPath = path.join(this.baseDir, thumbKey);
          await sharp(file)
            .resize(400, 400, { fit: "inside", withoutEnlargement: true })
            .webp({ quality: 80 })
            .toFile(thumbPath);
          thumbnailUrl = this.getPublicUrl(thumbKey);
        } catch {
          // Thumbnail generation failed — non-fatal
        }
      }
    }

    return {
      storageKey,
      url,
      thumbnailUrl,
      width,
      height,
      fileSize: file.length,
      mimeType,
      originalFilename: filename,
    };
  }

  async delete(storageKey: string): Promise<void> {
    const fullPath = path.join(this.baseDir, storageKey);
    // Delete the main file
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    // Delete associated thumbnail if it exists
    const ext = path.extname(storageKey);
    const base = storageKey.slice(0, -ext.length);
    const thumbKey = `${base}_thumb.webp`;
    const thumbPath = path.join(this.baseDir, thumbKey);
    if (fs.existsSync(thumbPath)) {
      fs.unlinkSync(thumbPath);
    }
  }

  getPublicUrl(storageKey: string): string {
    return `${this.publicBaseUrl}/${storageKey}`;
  }
}

function mimeToExt(mimeType: string): string {
  const map: Record<string, string> = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/avif": ".avif",
    "image/gif": ".gif",
    "image/svg+xml": ".svg",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "video/quicktime": ".mov",
    "application/pdf": ".pdf",
  };
  return map[mimeType] ?? "";
}
