import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";
import { config } from "../config/env.js";

// ── Prisma client for Supabase PostgreSQL with Driver Adapter ──
//
// Uses @prisma/adapter-pg to work on Cloudflare Workers (edge runtime).
// The pg Pool connects via TCP using nodejs_compat_v2.

let prismaInstance: PrismaClient | null = null;
let pool: Pool | null = null;

/**
 * Initialize Prisma with a PostgreSQL connection string.
 * Uses the PrismaPg driver adapter for Workers compatibility.
 */
export function initPrisma(databaseUrl?: string): PrismaClient {
  if (prismaInstance) return prismaInstance;

  const url = databaseUrl || process.env.DATABASE_URL || config.databaseUrl;

  // Create a connection pool
  pool = new Pool({ connectionString: url, max: 1 });

  // Create the Prisma client with the PG adapter
  const adapter = new PrismaPg(pool as any);
  prismaInstance = new PrismaClient({ adapter } as any);

  return prismaInstance;
}

/**
 * Get the current Prisma client instance.
 * Auto-initializes if not yet initialized (uses DATABASE_URL from env).
 */
export function getPrisma(): PrismaClient {
  if (!prismaInstance) {
    return initPrisma();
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
 */
export async function disconnectPrisma(): Promise<void> {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    prismaInstance = null;
  }
  if (pool) {
    await pool.end();
    pool = null;
  }
}

// ── Backward compatibility stubs ──

export function initPrismaFromD1(_d1Binding: any): PrismaClient {
  return initPrisma();
}

export function initPrismaLocal(databaseUrl: string): PrismaClient {
  return initPrisma(databaseUrl);
}
