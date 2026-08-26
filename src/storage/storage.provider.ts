import { v4 as uuidv4 } from "uuid";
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
    file: ArrayBuffer | Uint8Array,
    filename: string,
    mimeType: string,
    options?: { generateThumbnail?: boolean }
  ): Promise<UploadResult>;
  delete(storageKey: string): Promise<void>;
  getPublicUrl(storageKey: string): string;
}

// ── R2 binding type (minimal) ──

interface R2Bucket {
  put(key: string, value: ReadableStream | ArrayBuffer | ArrayBufferView | string, options?: { httpMetadata?: Record<string, string> }): Promise<void>;
  delete(key: string): Promise<void>;
  get(key: string): Promise<{ body: ArrayBuffer } | null>;
  head(key: string): Promise<{ size: number } | null>;
}

// ── Module-level R2 binding (set by Worker entry point) ──

let r2Bucket: R2Bucket | null = null;

export function setR2Bucket(bucket: R2Bucket): void {
  r2Bucket = bucket;
}

export function hasR2Bucket(): boolean {
  return r2Bucket !== null;
}

// ── Factory ──

export function createStorageProvider(): StorageProvider {
  if (r2Bucket) {
    return new R2StorageProvider(r2Bucket);
  }
  const provider = config.storage.provider.toLowerCase();
  switch (provider) {
    case "local":
      return new LocalStorageProvider();
    case "s3":
    case "r2":
    case "cloudinary":
      if (!r2Bucket) {
        console.warn(`[STORAGE] Provider "${provider}" requested but no R2 binding set — using local storage.`);
      }
      return new LocalStorageProvider();
    default:
      return new LocalStorageProvider();
  }
}

// ── R2 storage provider (Cloudflare Workers) ──

class R2StorageProvider implements StorageProvider {
  constructor(private bucket: R2Bucket) { }

  async save(
    file: ArrayBuffer | Uint8Array,
    filename: string,
    mimeType: string,
    _options?: { generateThumbnail?: boolean }
  ): Promise<UploadResult> {
    const ext = mimeToExt(mimeType) || extractExt(filename);
    const id = uuidv4();
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, "0");
    const subdir = `${year}/${month}`;
    const baseName = `${id}${ext}`;
    const storageKey = `${subdir}/${baseName}`;

    const data = file instanceof ArrayBuffer ? file : new Uint8Array(file);

    await this.bucket.put(storageKey, data as any, {
      httpMetadata: {
        contentType: mimeType,
      },
    });

    const url = this.getPublicUrl(storageKey);

    return {
      storageKey,
      url,
      thumbnailUrl: undefined, // Thumbnails handled by Cloudflare Images or client-side
      width: undefined,
      height: undefined,
      fileSize: data.byteLength,
      mimeType,
      originalFilename: filename,
    };
  }

  async delete(storageKey: string): Promise<void> {
    await this.bucket.delete(storageKey);
    // Also try to delete thumbnail variant
    const ext = extractExt(storageKey);
    const base = storageKey.slice(0, -ext.length);
    const thumbKey = `${base}_thumb.webp`;
    try {
      await this.bucket.delete(thumbKey);
    } catch {
      // Thumbnail may not exist — non-fatal
    }
  }

  getPublicUrl(storageKey: string): string {
    return `${config.storage.publicBaseUrl}/${storageKey}`;
  }
}

// ── Local filesystem provider (development only) ──

class LocalStorageProvider implements StorageProvider {
  private baseDir: string;
  private publicBaseUrl: string;

  constructor() {
    // Use dynamic import for fs/path to avoid issues on Workers
    this.baseDir = "";
    this.publicBaseUrl = config.storage.publicBaseUrl;
  }

  private async getFs() {
    const fs = await import("node:fs");
    const path = await import("node:path");
    const { fileURLToPath } = await import("node:url");
    return { fs, path, fileURLToPath };
  }

  private async ensureBaseDir() {
    const { fs, path, fileURLToPath } = await this.getFs();
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = path.dirname(__filename);
    this.baseDir = path.resolve(__dirname, "../../../", config.storage.localDir);
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async save(
    file: ArrayBuffer | Uint8Array,
    filename: string,
    mimeType: string,
    _options?: { generateThumbnail?: boolean }
  ): Promise<UploadResult> {
    await this.ensureBaseDir();
    const { fs, path } = await this.getFs();

    const ext = mimeToExt(mimeType) || extractExt(filename);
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

    const data = file instanceof ArrayBuffer ? Buffer.from(file) : Buffer.from(file);
    fs.writeFileSync(fullPath, data);

    const url = this.getPublicUrl(storageKey);

    return {
      storageKey,
      url,
      thumbnailUrl: undefined,
      width: undefined,
      height: undefined,
      fileSize: data.length,
      mimeType,
      originalFilename: filename,
    };
  }

  async delete(storageKey: string): Promise<void> {
    await this.ensureBaseDir();
    const { fs, path } = await this.getFs();
    const fullPath = path.join(this.baseDir, storageKey);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
    const ext = extractExt(storageKey);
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

// ── Helpers ──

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

function extractExt(filename: string): string {
  const idx = filename.lastIndexOf(".");
  return idx >= 0 ? filename.slice(idx) : "";
}
