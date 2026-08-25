import { prisma } from "../database/prisma.js";
import type { Request } from "express";

export async function logAudit(
  req: Request,
  action: string,
  entity?: string,
  entityId?: string,
  metadata?: Record<string, unknown>
): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: req.user?.id ?? null,
        action,
        entity: entity ?? null,
        entityId: entityId ?? null,
        metadata: metadata ? JSON.stringify(metadata) : null,
        ipAddress: req.ip ?? null,
        userAgent: req.get("user-agent") ?? null,
      },
    });
  } catch (err) {
    // Audit logging should never break the request
    console.error("[AUDIT] Failed to log:", err);
  }
}
