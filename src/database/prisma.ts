import { PrismaClient } from "@prisma/client";
import { PrismaD1 } from "@prisma/adapter-d1";

// ── Lazy Prisma client for Cloudflare Workers + D1 ──
//
// On Workers, the D1 binding (env.DB) is only available
// inside the fetch handler. We initialize the Prisma client
// once per Worker invocation via `initPrisma(env.DB)`.
//
// For local development (Node.js), we fall back to a
// standard PrismaClient with a SQLite file URL.

let prismaInstance: PrismaClient | null = null;

type D1Like = {
  prepare: (sql: string) => unknown;
  batch: (stmts: unknown[]) => unknown;
  exec: (sql: string) => unknown;
};

/**
 * Initialize Prisma with a D1 binding (Workers).
 * Called from the Worker fetch handler on each cold start.
 */
export function initPrismaFromD1(d1Binding: D1Like): PrismaClient {
  if (prismaInstance) return prismaInstance;
  const adapter = new PrismaD1(d1Binding as any);
  prismaInstance = new PrismaClient({ adapter } as any);
  return prismaInstance;
}

/**
 * Initialize Prisma with a standard connection string (Node.js dev).
 */
export function initPrismaLocal(databaseUrl: string): PrismaClient {
  if (prismaInstance) return prismaInstance;
  prismaInstance = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
  });
  return prismaInstance;
}

/**
 * Get the current Prisma client instance.
 * Throws if not initialized.
 */
export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    throw new Error(
      "Prisma client not initialized. Call initPrismaFromD1(env.DB) or initPrismaLocal(url) first."
    );
  }
  return prismaInstance;
}

/**
 * Proxy that forwards property access to the lazy Prisma instance.
 * This allows existing code to `import { prisma } from "./prisma.js"`
 * without changes — it will resolve to the initialized instance.
 */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const instance = getPrisma();
    const value = Reflect.get(instance, prop, receiver);
    return typeof value === "function" ? value.bind(instance) : value;
  },
}) as PrismaClient;

/**
 * Disconnect the Prisma client (for graceful shutdown in Node.js).
 * On Workers, this is a no-op.
 */
export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
}
