import { describe, expect, it, vi } from "vitest";
import {
  assignPairSchema,
  assignmentsOverviewQuerySchema,
  createCashDropSchema,
  createHandoverSchema,
} from "./assignments.schema";
import {
  assertPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { ForbiddenError, ValidationError } from "@/server/utils/errors";

vi.mock("server-only", () => ({}));

import {
  computeCashDropTotals,
  resolveShiftWindow,
} from "./assignments.service";

function makeCtx(role: AuthContext["role"]): AuthContext {
  return {
    userId: "user-1",
    stationId: "station-1",
    role,
    employeeId: role === "CA" ? "emp-ca-1" : null,
    email: "test@example.com",
    fullName: "Test User",
    sessionId: "sess-1",
  };
}

describe("assignments.schema", () => {
  it("validates overview query params", () => {
    const parsed = assignmentsOverviewQuerySchema.parse({
      shiftNumber: "2",
      businessDate: "2026-12-25",
      fuelType: "MS",
      status: "ASSIGNED",
    });
    expect(parsed.shiftNumber).toBe(2);
    expect(parsed.fuelType).toBe("MS");
    expect(parsed.status).toBe("ASSIGNED");
  });

  it("rejects invalid shiftNumber in overview query", () => {
    expect(() =>
      assignmentsOverviewQuerySchema.parse({ shiftNumber: "4" }),
    ).toThrow();
  });

  it("validates assignPairSchema", () => {
    const parsed = assignPairSchema.parse({
      pumpId: "pump-1",
      side: "FRONT",
      caId: "emp-1",
      shiftNumber: 2,
      businessDate: "2026-12-25",
      startTime: "14:00",
      endTime: "22:00",
    });
    expect(parsed.side).toBe("FRONT");
    expect(parsed.shiftNumber).toBe(2);
  });

  it("rejects handover reading where closingMeter < openingMeter", () => {
    expect(() =>
      createHandoverSchema.parse({
        pumpId: "pump-1",
        side: "FRONT",
        shiftNumber: 2,
        businessDate: "2026-12-25",
        incomingCaId: "emp-2",
        readings: [
          { nozzleId: "n-1", openingMeter: 1000, closingMeter: 990 },
        ],
      }),
    ).toThrow();
  });

  it("rejects cash drop with neither denominations nor amount", () => {
    expect(() =>
      createCashDropSchema.parse({
        caId: "emp-1",
        shiftNumber: 2,
        businessDate: "2026-12-25",
      }),
    ).toThrow();
  });
});

describe("assignments helpers", () => {
  it("computes cash drop totalPieces and calculatedCash accurately", () => {
    const res = computeCashDropTotals({
      "500": 4,
      "200": 2,
      "100": 1,
      "5c": 3,
      "1c": 2,
    });
    expect(res.totalPieces).toBe(12);
    expect(res.calculatedCash).toBe(2517);
  });

  it("resolves overnight shift 3 window across midnight", () => {
    const { start, end } = resolveShiftWindow("2026-12-25", 3);
    expect(start.toISOString()).toBe("2026-12-25T22:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-26T06:00:00.000Z");
  });

  it("throws ValidationError when endAt <= startAt", () => {
    expect(() =>
      resolveShiftWindow(
        "2026-12-25",
        2,
        "2026-12-25T18:00:00.000Z",
        "2026-12-25T14:00:00.000Z",
      ),
    ).toThrow(ValidationError);
  });
});

describe("assignments RBAC", () => {
  it("allows MANAGER to write assignments and create handovers", () => {
    expect(() =>
      assertPermission(makeCtx("MANAGER"), "assignments:write"),
    ).not.toThrow();
    expect(() =>
      assertPermission(makeCtx("MANAGER"), "handovers:create"),
    ).not.toThrow();
  });

  it("blocks CA and CASHIER from writing assignments", () => {
    expect(() =>
      assertPermission(makeCtx("CA"), "assignments:write"),
    ).toThrow(ForbiddenError);
    expect(() =>
      assertPermission(makeCtx("CASHIER"), "assignments:write"),
    ).toThrow(ForbiddenError);
  });
});

