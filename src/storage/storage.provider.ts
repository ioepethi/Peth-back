import { v4 as uuidv4 } from "uuid";
import { createClient } from "@supabase/supabase-js";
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
  /** Base64-encoded file data (used by D1StorageProvider) */
  fileData?: string;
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
    case "supabase":
      return new SupabaseStorageProvider();
    case "d1":
    case "base64":
      return new D1StorageProvider();
    case "local":
      return new LocalStorageProvider();
    case "s3":
    case "r2":
    case "cloudinary":
      if (!r2Bucket) {
        console.warn(`[STORAGE] Provider "${provider}" requested but no R2 binding set — using D1 base64 storage.`);
      }
      return new D1StorageProvider();
    default:
      return new SupabaseStorageProvider();
  }
}

// ── Supabase storage provider ──

class SupabaseStorageProvider implements StorageProvider {
  private supabase: ReturnType<typeof createClient>;
  private bucket: string;
  private publicBaseUrl: string;

  constructor() {
    const url = process.env.SUPABASE_URL || (config as any).storage?.supabaseUrl || "";
    const serviceKey = process.env.SUPABASE_SERVICE_KEY || (config as any).storage?.supabaseServiceKey || "";
    this.bucket = process.env.SUPABASE_STORAGE_BUCKET || (config as any).storage?.supabaseBucket || "peth-media";
    this.publicBaseUrl = process.env.STORAGE_PUBLIC_BASE_URL || config.storage.publicBaseUrl;

    if (!url || !serviceKey) {
      throw new Error("Supabase storage requires SUPABASE_URL and SUPABASE_SERVICE_KEY env vars");
    }

    this.supabase = createClient(url, serviceKey, {
      auth: { persistSession: false },
    });
  }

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
    const storageKey = `${year}/${month}/${id}${ext}`;

    const data = file instanceof ArrayBuffer ? new Uint8Array(file) : file;

    const { error } = await this.supabase.storage
      .from(this.bucket)
      .upload(storageKey, data as any, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase upload failed: ${error.message}`);
    }

    const url = this.getPublicUrl(storageKey);

    return {
      storageKey,
      url,
      thumbnailUrl: undefined,
      width: undefined,
      height: undefined,
      fileSize: data.byteLength,
      mimeType,
      originalFilename: filename,
    };
  }

  async delete(storageKey: string): Promise<void> {
    const { error } = await this.supabase.storage
      .from(this.bucket)
      .remove([storageKey]);
    if (error) {
      console.error(`[STORAGE] Supabase delete failed: ${error.message}`);
    }
  }

  getPublicUrl(storageKey: string): string {
    return `${this.publicBaseUrl}/${storageKey}`;
  }
}

// ── D1 base64 storage provider (stores files in the database) ──

class D1StorageProvider implements StorageProvider {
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
    const storageKey = `${year}/${month}/${id}${ext}`;

    const data = file instanceof ArrayBuffer ? new Uint8Array(file) : file;
    const base64 = uint8ArrayToBase64(data);
    const url = this.getPublicUrl(storageKey);

    return {
      storageKey,
      url,
      thumbnailUrl: undefined,
      width: undefined,
      height: undefined,
      fileSize: data.byteLength,
      mimeType,
      originalFilename: filename,
      fileData: base64,
    };
  }

  async delete(_storageKey: string): Promise<void> {
    // Deletion handled by the media route (deletes MediaData row via Prisma)
  }

  getPublicUrl(storageKey: string): string {
    // Files are served via the API endpoint: /api/v1/media/:id/file
    // The storageKey is used as a reference; the actual URL uses the media ID
    return `${config.storage.publicBaseUrl}/file/${storageKey}`;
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
      httpMetadata: { contentType: mimeType },
    });

    const url = this.getPublicUrl(storageKey);

    return {
      storageKey,
      url,
      thumbnailUrl: undefined,
      width: undefined,
      height: undefined,
      fileSize: data.byteLength,
      mimeType,
      originalFilename: filename,
    };
  }

  async delete(storageKey: string): Promise<void> {
    await this.bucket.delete(storageKey);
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

function uint8ArrayToBase64(data: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(data).toString("base64");
  }
  // Fallback for environments without Buffer
  let binary = "";
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i]);
  }
  return btoa(binary);
}
