import "server-only";

import { getDb } from "@/server/db";
import { hashPassword, verifyPassword } from "./password";
import {
  assertPermission,
  ROLE_PERMISSIONS,
  toUiRole,
  type AuthContext,
  type Permission,
} from "./rbac";
import { createSession } from "./session";
import { ConflictError, NotFoundError, UnauthorizedError } from "@/server/utils/errors";
import type { LoginInput, RegisterUserInput } from "./auth.schema";

export interface PublicUser {
  id: string;
  stationId: string;
  employeeId: string | null;
  email: string;
  fullName: string;
  role: AuthContext["role"];
  uiRole: ReturnType<typeof toUiRole>;
  permissions: Permission[];
}

function toPublicUser(user: {
  id: string;
  stationId: string;
  employeeId: string | null;
  email: string;
  fullName: string;
  role: AuthContext["role"];
}): PublicUser {
  return {
    id: user.id,
    stationId: user.stationId,
    employeeId: user.employeeId,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    uiRole: toUiRole(user.role),
    permissions: [...ROLE_PERMISSIONS[user.role]],
  };
}

export async function loginUser(
  input: LoginInput,
  meta: { userAgent?: string | null; ipAddress?: string | null },
): Promise<{ user: PublicUser; expiresAt: Date }> {
  const db = getDb();
  const user = await db.user.findUnique({
    where: { email: input.email },
    select: {
      id: true,
      stationId: true,
      employeeId: true,
      email: true,
      fullName: true,
      role: true,
      passwordHash: true,
      isActive: true,
    },
  });

  if (!user || !user.isActive || !verifyPassword(input.password, user.passwordHash)) {
    throw new UnauthorizedError("Invalid email or password.");
  }

  const { expiresAt } = await createSession(user.id, meta);

  await db.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  return { user: toPublicUser(user), expiresAt };
}

/** Owner-only user provisioning scoped strictly to the actor's `stationId`. */
export async function registerUser(
  ctx: AuthContext,
  input: RegisterUserInput,
): Promise<PublicUser> {
  assertPermission(ctx, "users:manage");

  const db = getDb();
  const existing = await db.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (existing) {
    throw new ConflictError("A user with this email already exists.");
  }

  if (input.employeeId) {
    const employee = await db.employee.findFirst({
      where: { id: input.employeeId, stationId: ctx.stationId },
      select: { id: true },
    });
    if (!employee) {
      throw new NotFoundError("Linked employee not found in this station.");
    }
  }

  const created = await db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: {
        stationId: ctx.stationId,
        employeeId: input.employeeId ?? null,
        email: input.email,
        passwordHash: hashPassword(input.password),
        fullName: input.fullName,
        phone: input.phone ?? null,
        role: input.role,
      },
      select: {
        id: true,
        stationId: true,
        employeeId: true,
        email: true,
        fullName: true,
        role: true,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "user",
        entityId: user.id,
        action: "USER_CREATED",
        afterState: {
          email: user.email,
          fullName: user.fullName,
          role: user.role,
          employeeId: user.employeeId,
        },
      },
    });

    return user;
  });

  return toPublicUser(created);
}

export async function getCurrentUser(ctx: AuthContext): Promise<PublicUser> {
  return toPublicUser({
    id: ctx.userId,
    stationId: ctx.stationId,
    employeeId: ctx.employeeId,
    email: ctx.email,
    fullName: ctx.fullName,
    role: ctx.role,
  });
}

