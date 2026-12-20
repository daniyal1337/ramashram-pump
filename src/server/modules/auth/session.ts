import "server-only";

import { cookies } from "next/headers";
import { getDb } from "@/server/db";
import { UnauthorizedError } from "@/server/utils/errors";
import { assertPermission, assertRole, type AuthContext, type DbRole, type Permission } from "./rbac";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_MS,
} from "./token";

interface CreateSessionMeta {
  userAgent?: string | null;
  ipAddress?: string | null;
}

function readCookieFromHeader(cookieHeader: string | null, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

async function readSessionToken(req?: Request): Promise<string | null> {
  if (req) {
    return readCookieFromHeader(req.headers.get("cookie"), SESSION_COOKIE_NAME);
  }
  const jar = await cookies();
  return jar.get(SESSION_COOKIE_NAME)?.value ?? null;
}

/** Creates a DB-backed session row (storing only SHA-256 hash) and sets HTTP-only cookie. */
export async function createSession(
  userId: string,
  meta: CreateSessionMeta = {},
): Promise<{ expiresAt: Date }> {
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await getDb().session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
      userAgent: meta.userAgent ?? null,
      ipAddress: meta.ipAddress ?? null,
    },
  });

  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  });

  return { expiresAt };
}

/** Validates the active session token against MySQL and returns a typed `AuthContext`. */
export async function getSession(req?: Request): Promise<AuthContext | null> {
  const token = await readSessionToken(req);
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  const session = await getDb().session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          stationId: true,
          employeeId: true,
          email: true,
          fullName: true,
          role: true,
          isActive: true,
        },
      },
    },
  });

  if (!session || session.revokedAt !== null || session.expiresAt <= new Date()) {
    return null;
  }
  if (!session.user.isActive) return null;

  return {
    sessionId: session.id,
    userId: session.user.id,
    stationId: session.user.stationId,
    employeeId: session.user.employeeId,
    email: session.user.email,
    fullName: session.user.fullName,
    role: session.user.role,
  };
}

/** Revokes the current session in MySQL and clears the session cookie. */
export async function revokeCurrentSession(req?: Request): Promise<void> {
  const token = await readSessionToken(req);
  if (token) {
    const tokenHash = hashSessionToken(token);
    await getDb().session.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  const jar = await cookies();
  jar.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function requireAuth(req?: Request): Promise<AuthContext> {
  const ctx = await getSession(req);
  if (!ctx) throw new UnauthorizedError();
  return ctx;
}

export async function requireRole(
  allowedRoles: readonly DbRole[],
  req?: Request,
): Promise<AuthContext> {
  const ctx = await requireAuth(req);
  assertRole(ctx, allowedRoles);
  return ctx;
}

export async function requirePermission(
  permission: Permission,
  req?: Request,
): Promise<AuthContext> {
  const ctx = await requireAuth(req);
  assertPermission(ctx, permission);
  return ctx;
}

