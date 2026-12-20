import { describe, expect, it } from "vitest";
import { ForbiddenError } from "@/server/utils/errors";
import {
  assertPermission,
  assertRole,
  assertSameStation,
  assertSelfOrRoles,
  hasPermission,
  toDbRole,
  toUiRole,
  type AuthContext,
} from "./rbac";

function makeCtx(overrides: Partial<AuthContext>): AuthContext {
  return {
    sessionId: "sess-1",
    userId: "user-1",
    stationId: "station-1",
    employeeId: "emp-1",
    email: "user@ramashram.local",
    fullName: "Test User",
    role: "OWNER",
    ...overrides,
  };
}

describe("RBAC matrix", () => {
  it("maps cleanly between DB roles and UI roles", () => {
    expect(toUiRole("OWNER")).toBe("owner");
    expect(toUiRole("MANAGER")).toBe("manager");
    expect(toUiRole("CASHIER")).toBe("cashier");
    expect(toUiRole("CA")).toBe("ca");
    expect(toDbRole("owner")).toBe("OWNER");
    expect(toDbRole("ca")).toBe("CA");
  });

  it("grants OWNER full administrative & financial permissions", () => {
    expect(hasPermission("OWNER", "users:manage")).toBe(true);
    expect(hasPermission("OWNER", "settings:write")).toBe(true);
    expect(hasPermission("OWNER", "audit:read")).toBe(true);
    expect(hasPermission("OWNER", "shift:reopen")).toBe(true);
    expect(hasPermission("OWNER", "cash:drawer_reverse")).toBe(true);
    expect(hasPermission("OWNER", "employees:payroll")).toBe(true);
  });

  it("allows MANAGER operational control while blocking drawer mutations & payroll", () => {
    expect(hasPermission("MANAGER", "pumps:maintenance")).toBe(true);
    expect(hasPermission("MANAGER", "handovers:create")).toBe(true);
    expect(hasPermission("MANAGER", "sales:close_day")).toBe(true);
    expect(hasPermission("MANAGER", "cash:settlement_read")).toBe(true);
    expect(hasPermission("MANAGER", "cash:drawer_mutate")).toBe(false);
    expect(hasPermission("MANAGER", "cash:deposit_confirm")).toBe(false);
    expect(hasPermission("MANAGER", "employees:payroll")).toBe(false);
    expect(hasPermission("MANAGER", "users:manage")).toBe(false);
    expect(hasPermission("MANAGER", "settings:write")).toBe(false);
  });

  it("allows CASHIER drawer and deposit confirmation while blocking forecourt admin & close day", () => {
    expect(hasPermission("CASHIER", "cash:drawer_mutate")).toBe(true);
    expect(hasPermission("CASHIER", "cash:deposit_confirm")).toBe(true);
    expect(hasPermission("CASHIER", "credit:payment")).toBe(true);
    expect(hasPermission("CASHIER", "expenses:write")).toBe(true);
    expect(hasPermission("CASHIER", "sales:meter_override")).toBe(false);
    expect(hasPermission("CASHIER", "sales:close_day")).toBe(false);
    expect(hasPermission("CASHIER", "pumps:write")).toBe(false);
    expect(hasPermission("CASHIER", "uploads:review")).toBe(false);
  });

  it("strictly scopes CA to own meters, deposits, credit sales, and self views", () => {
    expect(hasPermission("CA", "dashboard:read_self")).toBe(true);
    expect(hasPermission("CA", "dashboard:read_all")).toBe(false);
    expect(hasPermission("CA", "sales:submit_own_meter")).toBe(true);
    expect(hasPermission("CA", "sales:meter_override")).toBe(false);
    expect(hasPermission("CA", "sales:close_day")).toBe(false);
    expect(hasPermission("CA", "cash:deposit_submit")).toBe(true);
    expect(hasPermission("CA", "cash:deposit_confirm")).toBe(false);
    expect(hasPermission("CA", "cash:drawer_read")).toBe(false);
    expect(hasPermission("CA", "tasks:assign")).toBe(false);
    expect(hasPermission("CA", "tasks:update_own")).toBe(true);
  });

  it("throws ForbiddenError for disallowed actions and cross-station access", () => {
    const caCtx = makeCtx({ role: "CA", employeeId: "emp-ca-11" });
    expect(() => assertPermission(caCtx, "settings:write")).toThrow(ForbiddenError);
    expect(() => assertRole(caCtx, ["OWNER", "MANAGER"])).toThrow(ForbiddenError);
    expect(() => assertSameStation(caCtx, "station-2")).toThrow(ForbiddenError);
    expect(() => assertSameStation(caCtx, "station-1")).not.toThrow();
    expect(() => assertSelfOrRoles(caCtx, "emp-ca-11")).not.toThrow();
    expect(() => assertSelfOrRoles(caCtx, "emp-ca-99")).toThrow(ForbiddenError);

    const ownerCtx = makeCtx({ role: "OWNER" });
    expect(() => assertSelfOrRoles(ownerCtx, "emp-ca-99")).not.toThrow();
  });
});

