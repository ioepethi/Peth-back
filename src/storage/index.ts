import { createStorageProvider, type StorageProvider } from "./storage.provider.js";

// Singleton storage provider
let provider: StorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (!provider) {
    provider = createStorageProvider();
  }
  return provider;
}

export type { UploadResult, StorageProvider } from "./storage.provider.js";
