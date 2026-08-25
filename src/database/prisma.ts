import { PrismaClient } from "@prisma/client";
import { config } from "../config/env.js";

const prismaClient = new PrismaClient({
  log: config.isDevelopment ? ["query", "warn", "error"] : ["warn", "error"],
});

export type Prisma = typeof prismaClient;

export const prisma = prismaClient;

export async function disconnectPrisma(): Promise<void> {
  await prisma.$disconnect();
}
