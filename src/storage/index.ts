import { createStorageProvider, setR2Bucket, type StorageProvider } from "./storage.provider.js";

// Singleton storage provider
let provider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (!provider) {
    provider = createStorageProvider();
  }
  return provider;
}

/** Reset the cached provider (useful when R2 binding is set after first use). */
export function resetStorageProvider(): void {
  provider = null;
}

/** Set the R2 binding for use in Workers. Call from the Worker entry point. */
export function initR2Storage(bucket: any): void {
  setR2Bucket(bucket);
  resetStorageProvider();
}

export type { UploadResult, StorageProvider } from "./storage.provider.js";
