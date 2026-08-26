import bcrypt from "bcryptjs";
import { prisma } from "../database/prisma.js";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "./jwt.js";
import {
  UnauthorizedError,
  BadRequestError,
  ConflictError,
} from "../common/errors.js";
import { config } from "../config/env.js";

// ── Login ──

export async function login(email: string, password: string) {
  const user = await prisma.user.findFirst({
    where: { email: email.toLowerCase(), deletedAt: null },
  });

  if (!user) {
    throw new UnauthorizedError("Invalid email or password");
  }

  if (!user.isActive) {
    throw new UnauthorizedError("Account is disabled");
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    throw new UnauthorizedError("Invalid email or password");
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const payload = { id: user.id, email: user.email, role: user.role };
  const accessToken = signAccessToken(payload);
  const refreshToken = await createRefreshToken(user.id, payload);

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    accessToken,
    refreshToken,
  };
}

// ── Refresh token management ──

async function createRefreshToken(
  userId: string,
  payload: { id: string; email: string; role: string }
): Promise<string> {
  // Add a unique jti (JWT ID) to ensure each token is unique even if created in the same second
  const token = signRefreshToken({ ...payload, jti: `${userId}-${Date.now()}-${Math.random().toString(36).slice(2)}` } as any);
  // Parse expiry duration (e.g. "7d" -> 7 days)
  const expiresAt = parseExpiry(config.jwt.refreshExpires);
  await prisma.refreshToken.create({
    data: { token, userId, expiresAt },
  });
  return token;
}

function parseExpiry(expires: string): Date {
  const match = expires.match(/^(\d+)([smhd])$/);
  if (!match) return new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const num = parseInt(match[1], 10);
  const unit = match[2];
  const ms: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return new Date(Date.now() + num * ms[unit]);
}

// ── Refresh access token ──

export async function refreshTokens(refreshToken: string) {
  let payload: { id: string; email: string; role: string };
  try {
    payload = verifyRefreshToken(refreshToken);
  } catch {
    throw new UnauthorizedError("Invalid refresh token");
  }

  const stored = await prisma.refreshToken.findUnique({
    where: { token: refreshToken },
  });

  if (!stored || stored.revokedAt || stored.expiresAt < new Date()) {
    throw new UnauthorizedError("Refresh token expired or revoked");
  }

  // Revoke the old token (rotation)
  await prisma.refreshToken.update({
    where: { id: stored.id },
    data: { revokedAt: new Date() },
  });

  const user = await prisma.user.findFirst({
    where: { id: payload.id, deletedAt: null },
  });

  if (!user || !user.isActive) {
    throw new UnauthorizedError("User not found or disabled");
  }

  const newPayload = { id: user.id, email: user.email, role: user.role };
  const newAccessToken = signAccessToken(newPayload);
  const newRefreshToken = await createRefreshToken(user.id, newPayload);

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
}

// ── Logout (revoke refresh token) ──

export async function logout(refreshToken: string | undefined): Promise<void> {
  if (!refreshToken) return;
  await prisma.refreshToken.updateMany({
    where: { token: refreshToken, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ── Get current user ──

export async function getCurrentUser(userId: string) {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, name: true, email: true, role: true, isActive: true, lastLoginAt: true },
  });
  if (!user) throw new UnauthorizedError("User not found");
  return user;
}

// ── Change password ──

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<void> {
  const user = await prisma.user.findFirst({
    where: { id: userId, deletedAt: null },
  });
  if (!user) throw new UnauthorizedError("User not found");

  const valid = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!valid) {
    throw new BadRequestError("Current password is incorrect");
  }

  if (newPassword.length < 8) {
    throw new BadRequestError("New password must be at least 8 characters");
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: newHash },
  });

  // Revoke all refresh tokens (force re-login)
  await prisma.refreshToken.updateMany({
    where: { userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

// ── Create admin user (used by seed script) ──

export async function createUser(
  name: string,
  email: string,
  password: string,
  role = "ADMIN"
) {
  const existing = await prisma.user.findFirst({
    where: { email: email.toLowerCase() },
  });
  if (existing) {
    throw new ConflictError("Email already in use");
  }

  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.user.create({
    data: { name, email: email.toLowerCase(), passwordHash, role },
  });
}
