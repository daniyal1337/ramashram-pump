import type { Role } from "@/data/types";
import { ForbiddenError } from "@/server/utils/errors";

export type DbRole = "OWNER" | "MANAGER" | "CASHIER" | "CA";

export const ALL_ROLES: readonly DbRole[] = ["OWNER", "MANAGER", "CASHIER", "CA"];

export interface AuthContext {
  userId: string;
  stationId: string;
  role: DbRole;
  employeeId: string | null;
  email: string;
  fullName: string;
  sessionId: string;
}

export type Permission =
  // Dashboard
  | "dashboard:read_all"
  | "dashboard:read_self"
  // Forecourt, Pumps & Assignments
  | "pumps:read"
  | "pumps:write"
  | "pumps:maintenance"
  | "assignments:read"
  | "assignments:write"
  | "handovers:create"
  // Stock & Tanks
  | "stock:read"
  | "stock:deliveries"
  | "stock:dips"
  // Day Sales & Closing
  | "sales:read"
  | "sales:submit_own_meter"
  | "sales:meter_override"
  | "sales:testing"
  | "sales:settlement_edit"
  | "sales:close_day"
  // Cash Drawer & CA Deposits
  | "cash:drawer_read"
  | "cash:drawer_mutate"
  | "cash:drawer_reverse"
  | "cash:settlement_read"
  | "cash:deposit_submit"
  | "cash:deposit_confirm"
  // Credit / Udhar
  | "credit:read"
  | "credit:sale"
  | "credit:payment"
  | "credit:reverse"
  // Expenses & Purchases
  | "expenses:read"
  | "expenses:write"
  | "purchases:read"
  | "purchases:write"
  | "purchases:pay"
  // People / HR / Payroll
  | "employees:read"
  | "employees:attendance"
  | "employees:payroll"
  | "ca:read_self"
  // Daily Sheet, Reports & Analytics
  | "daily_sheet:read"
  | "daily_sheet:write"
  | "reports:read"
  | "reports:export"
  | "analytics:read"
  // Reminders, Tasks & Uploads
  | "reminders:read"
  | "reminders:write"
  | "tasks:read_all"
  | "tasks:read_self"
  | "tasks:assign"
  | "tasks:update_own"
  | "uploads:read"
  | "uploads:write"
  | "uploads:review"
  // Settings, Users & Audit
  | "settings:read"
  | "settings:write"
  | "users:manage"
  | "audit:read"
  | "shift:reopen";

/**
 * Authoritative RBAC matrix aligned with Part 4 of the Ramashram architecture roadmap.
 * Note: MySQL has no native RLS, so every server route and service checks this matrix
 * AND scopes queries to `ctx.stationId` (plus `ctx.employeeId` for CA self-scoped reads/writes).
 */
export const ROLE_PERMISSIONS: Readonly<Record<DbRole, ReadonlySet<Permission>>> = {
  OWNER: new Set<Permission>([
    "dashboard:read_all",
    "pumps:read",
    "pumps:write",
    "pumps:maintenance",
    "assignments:read",
    "assignments:write",
    "handovers:create",
    "stock:read",
    "stock:deliveries",
    "stock:dips",
    "sales:read",
    "sales:submit_own_meter",
    "sales:meter_override",
    "sales:testing",
    "sales:settlement_edit",
    "sales:close_day",
    "cash:drawer_read",
    "cash:drawer_mutate",
    "cash:drawer_reverse",
    "cash:settlement_read",
    "cash:deposit_submit",
    "cash:deposit_confirm",
    "credit:read",
    "credit:sale",
    "credit:payment",
    "credit:reverse",
    "expenses:read",
    "expenses:write",
    "purchases:read",
    "purchases:write",
    "purchases:pay",
    "employees:read",
    "employees:attendance",
    "employees:payroll",
    "ca:read_self",
    "daily_sheet:read",
    "daily_sheet:write",
    "reports:read",
    "reports:export",
    "analytics:read",
    "reminders:read",
    "reminders:write",
    "tasks:read_all",
    "tasks:read_self",
    "tasks:assign",
    "tasks:update_own",
    "uploads:read",
    "uploads:write",
    "uploads:review",
    "settings:read",
    "settings:write",
    "users:manage",
    "audit:read",
    "shift:reopen",
  ]),

  MANAGER: new Set<Permission>([
    "dashboard:read_all",
    "pumps:read",
    "pumps:write",
    "pumps:maintenance",
    "assignments:read",
    "assignments:write",
    "handovers:create",
    "stock:read",
    "stock:deliveries",
    "stock:dips",
    "sales:read",
    "sales:meter_override",
    "sales:testing",
    "sales:settlement_edit",
    "sales:close_day",
    // Read-only CA settlement visibility; no drawer mutations or approvals
    "cash:settlement_read",
    "credit:read",
    "credit:sale",
    "credit:payment",
    "expenses:read",
    "expenses:write",
    "purchases:read",
    "purchases:write",
    "employees:read",
    "employees:attendance",
    "daily_sheet:read",
    "daily_sheet:write",
    "reports:read",
    "reports:export",
    "analytics:read",
    "reminders:read",
    "reminders:write",
    "tasks:read_all",
    "tasks:assign",
    "tasks:update_own",
    "uploads:read",
    "uploads:write",
  ]),

  CASHIER: new Set<Permission>([
    "dashboard:read_all",
    "assignments:read",
    "sales:read",
    "sales:settlement_edit",
    "cash:drawer_read",
    "cash:drawer_mutate",
    "cash:settlement_read",
    "cash:deposit_confirm",
    "credit:read",
    "credit:sale",
    "credit:payment",
    "expenses:read",
    "expenses:write",
    "daily_sheet:read",
    "reports:read",
    "reminders:read",
    "tasks:read_all",
    "tasks:assign",
    "tasks:update_own",
  ]),

  CA: new Set<Permission>([
    "dashboard:read_self",
    "assignments:read",
    "sales:submit_own_meter",
    "cash:deposit_submit",
    "cash:settlement_read",
    "credit:sale",
    "ca:read_self",
    "reminders:read",
    "tasks:read_self",
    "tasks:update_own",
  ]),
};

export function toUiRole(role: DbRole): Role {
  return role.toLowerCase() as Role;
}

export function toDbRole(role: Role): DbRole {
  return role.toUpperCase() as DbRole;
}

export function hasPermission(role: DbRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role].has(permission);
}

export function hasAnyRole(role: DbRole, allowedRoles: readonly DbRole[]): boolean {
  return allowedRoles.includes(role);
}

export function assertPermission(ctx: AuthContext, permission: Permission): void {
  if (!hasPermission(ctx.role, permission)) {
    throw new ForbiddenError(`Role ${ctx.role} lacks permission '${permission}'.`);
  }
}

export function assertRole(ctx: AuthContext, allowedRoles: readonly DbRole[]): void {
  if (!hasAnyRole(ctx.role, allowedRoles)) {
    throw new ForbiddenError(`Role ${ctx.role} is not allowed to access this resource.`);
  }
}

export function assertSameStation(ctx: AuthContext, stationId: string): void {
  if (ctx.stationId !== stationId) {
    throw new ForbiddenError("Cross-station access is denied.");
  }
}

/**
 * Allows `OWNER`/`MANAGER` (or explicit `allowedRoles`) to access any employee record,
 * while restricting `CA` strictly to their own linked `employeeId`.
 */
export function assertSelfOrRoles(
  ctx: AuthContext,
  targetEmployeeId: string,
  allowedRoles: readonly DbRole[] = ["OWNER", "MANAGER"],
): void {
  if (hasAnyRole(ctx.role, allowedRoles)) return;
  if (ctx.role === "CA" && ctx.employeeId !== null && ctx.employeeId === targetEmployeeId) return;
  throw new ForbiddenError("You can only access your own record.");
}

