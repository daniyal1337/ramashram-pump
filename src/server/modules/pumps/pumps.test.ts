import { describe, expect, it, vi } from "vitest";
import {
  forecourtQuerySchema,
  remapNozzleTankSchema,
  updatePumpStatusSchema,
} from "./pumps.schema";
import {
  assertPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { ForbiddenError } from "@/server/utils/errors";

vi.mock("server-only", () => ({}));

import { computePumpDisplayStatus } from "./pumps.service";

function makeCtx(role: AuthContext["role"]): AuthContext {
  return {
    userId: "user-1",
    stationId: "station-1",
    role,
    employeeId: role === "CA" ? "emp-1" : null,
    email: "test@example.com",
    fullName: "Test User",
    sessionId: "sess-1",
  };
}

describe("pumps.schema", () => {
  it("accepts valid forecourt query params", () => {
    const parsed = forecourtQuerySchema.parse({
      shiftNumber: "2",
      businessDate: "2026-12-23",
    });
    expect(parsed.shiftNumber).toBe(2);
    expect(parsed.businessDate).toBe("2026-12-23");
  });

  it("rejects invalid shiftNumber or businessDate", () => {
    expect(() =>
      forecourtQuerySchema.parse({ shiftNumber: "4" }),
    ).toThrow();
    expect(() =>
      forecourtQuerySchema.parse({ businessDate: "23-12-2026" }),
    ).toThrow();
  });

  it("validates updatePumpStatusSchema", () => {
    expect(updatePumpStatusSchema.parse({ status: "MAINTENANCE" }).status).toBe(
      "MAINTENANCE",
    );
    expect(() =>
      updatePumpStatusSchema.parse({ status: "BROKEN" }),
    ).toThrow();
  });

  it("validates remapNozzleTankSchema including null for CNG", () => {
    expect(remapNozzleTankSchema.parse({ tankId: null }).tankId).toBeNull();
    expect(remapNozzleTankSchema.parse({ tankId: "tank-ms1" }).tankId).toBe(
      "tank-ms1",
    );
    expect(() => remapNozzleTankSchema.parse({ tankId: "" })).toThrow();
  });
});

describe("pumps display status", () => {
  it("prioritizes Maintenance over all other states", () => {
    expect(
      computePumpDisplayStatus({
        pumpStatus: "MAINTENANCE",
        hasAssignedCa: true,
        hasOpenReadingWithoutClose: true,
      }),
    ).toBe("Maintenance");
  });

  it("returns Closing pending when reading has no closing meter", () => {
    expect(
      computePumpDisplayStatus({
        pumpStatus: "ACTIVE",
        hasAssignedCa: true,
        hasOpenReadingWithoutClose: true,
      }),
    ).toBe("Closing pending");
  });

  it("returns CA assigned when a CA is assigned", () => {
    expect(
      computePumpDisplayStatus({
        pumpStatus: "ACTIVE",
        hasAssignedCa: true,
        hasOpenReadingWithoutClose: false,
      }),
    ).toBe("CA assigned");
  });

  it("returns Active otherwise", () => {
    expect(
      computePumpDisplayStatus({
        pumpStatus: "ACTIVE",
        hasAssignedCa: false,
        hasOpenReadingWithoutClose: false,
      }),
    ).toBe("Active");
  });
});

describe("pumps RBAC", () => {
  it("allows OWNER and MANAGER to manage pumps", () => {
    expect(() => assertPermission(makeCtx("OWNER"), "pumps:read")).not.toThrow();
    expect(() =>
      assertPermission(makeCtx("OWNER"), "pumps:maintenance"),
    ).not.toThrow();
    expect(() =>
      assertPermission(makeCtx("MANAGER"), "pumps:write"),
    ).not.toThrow();
  });

  it("blocks CASHIER and CA from pump mutations", () => {
    expect(() =>
      assertPermission(makeCtx("CASHIER"), "pumps:maintenance"),
    ).toThrow(ForbiddenError);
    expect(() => assertPermission(makeCtx("CA"), "pumps:write")).toThrow(
      ForbiddenError,
    );
  });
});

