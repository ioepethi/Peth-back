import type { Request, Response, NextFunction } from "express";
import { UnauthorizedError, ForbiddenError } from "../common/errors.js";
import { verifyAccessToken } from "./jwt.js";
import { prisma } from "../database/prisma.js";

// ── Auth guard — requires a valid access token ──

export async function authGuard(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      throw new UnauthorizedError("Missing or invalid authorization header");
    }

    const token = header.slice(7);
    let payload: { id: string; email: string; role: string };
    try {
      payload = verifyAccessToken(token);
    } catch {
      throw new UnauthorizedError("Invalid or expired token");
    }

    const user = await prisma.user.findFirst({
      where: { id: payload.id, deletedAt: null },
      select: { id: true, email: true, name: true, role: true, isActive: true },
    });

    if (!user) {
      throw new UnauthorizedError("User not found");
    }

    if (!user.isActive) {
      throw new ForbiddenError("Account is disabled");
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

// ── Role guard — requires specific role(s) ──

export function roleGuard(...roles: string[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError("Authentication required"));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new ForbiddenError("Insufficient permissions"));
      return;
    }
    next();
  };
}

// ── Admin guard — requires ADMIN role ──

export const adminGuard = roleGuard("ADMIN");

// ── Optional auth — attaches user if token is present, but doesn't require it ──

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
      next();
      return;
    }
    const token = header.slice(7);
    try {
      const payload = verifyAccessToken(token);
      const user = await prisma.user.findFirst({
        where: { id: payload.id, deletedAt: null },
        select: { id: true, email: true, name: true, role: true, isActive: true },
      });
      if (user && user.isActive) {
        req.user = user;
      }
    } catch {
      // Ignore invalid tokens in optional mode
    }
    next();
  } catch (err) {
    next(err);
  }
}
