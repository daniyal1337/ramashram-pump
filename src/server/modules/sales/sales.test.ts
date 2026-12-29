import { describe, expect, it, vi, beforeEach } from "vitest";
import type { AuthContext } from "@/server/modules/auth/rbac";
import { ForbiddenError, ValidationError } from "@/server/utils/errors";
import {
  addFuelTestingSchema,
  closeDaySchema,
  meterCorrectionSchema,
  salesOverviewQuerySchema,
  saveClosingMeterSchema,
  updateCaSettlementSchema,
} from "./sales.schema";

const mockTx = {
  nozzle: { findFirst: vi.fn() },
  shiftInstance: { findUnique: vi.fn(), create: vi.fn(), findMany: vi.fn(), update: vi.fn() },
  pumpAssignment: { findFirst: vi.fn() },
  nozzleShiftReading: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
  fuelPrice: { findFirst: vi.fn() },
  meterCorrection: { create: vi.fn() },
  fuelTesting: { create: vi.fn() },
  employee: { findFirst: vi.fn() },
  caShiftSettlement: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  caDeposit: { findMany: vi.fn() },
  dailySheet: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
  auditLog: { create: vi.fn() },
};

const mockDb = {
  $transaction: vi.fn((fn: (tx: typeof mockTx) => unknown) => fn(mockTx)),
  shiftInstance: { findUnique: vi.fn(), findMany: vi.fn() },
  nozzle: { findMany: vi.fn() },
  fuelPrice: { findMany: vi.fn() },
  fuelDelivery: { count: vi.fn() },
  expense: { findMany: vi.fn() },
  cashDrawerEntry: { findMany: vi.fn() },
  dailySheet: { findUnique: vi.fn() },
};

vi.mock("@/server/db", () => ({
  getDb: () => mockDb,
}));

vi.mock("server-only", () => ({}));

import {
  addFuelTesting,
  closeDay,
  confirmMeterReading,
  correctMeterReading,
  getSalesOverview,
  saveClosingMeter,
  updateCaSettlement,
} from "./sales.service";

const ownerCtx: AuthContext = {
  userId: "user-owner",
  stationId: "station-1",
  role: "OWNER",
  employeeId: null,
  email: "owner@ramashram.test",
  fullName: "Owner",
  sessionId: "sess-1",
};

const caCtx: AuthContext = {
  userId: "user-ca-1",
  stationId: "station-1",
  role: "CA",
  employeeId: "emp-ca-1",
  email: "ca1@ramashram.test",
  fullName: "CA One",
  sessionId: "sess-2",
};

const cashierCtx: AuthContext = {
  userId: "user-cashier",
  stationId: "station-1",
  role: "CASHIER",
  employeeId: "emp-cashier",
  email: "cashier@ramashram.test",
  fullName: "Cashier",
  sessionId: "sess-3",
};

describe("sales.schema", () => {
  it("validates salesOverviewQuerySchema", () => {
    const ok = salesOverviewQuerySchema.parse({ shiftNumber: "2", businessDate: "2026-12-27" });
    expect(ok.shiftNumber).toBe(2);
    expect(() => salesOverviewQuerySchema.parse({ shiftNumber: 4 })).toThrow();
    expect(() => salesOverviewQuerySchema.parse({ businessDate: "27-12-2026" })).toThrow();
  });

  it("validates addFuelTestingSchema minimum qty 0.5", () => {
    expect(() =>
      addFuelTestingSchema.parse({
        nozzleId: "n1",
        shiftNumber: 1,
        businessDate: "2026-12-27",
        qty: 0.4,
        reason: "Density check",
      }),
    ).toThrow();

    const valid = addFuelTestingSchema.parse({
      nozzleId: "n1",
      shiftNumber: 1,
      businessDate: "2026-12-27",
      qty: 5,
      reason: "5L jar test",
    });
    expect(valid.qty).toBe(5);
  });

  it("validates saveClosingMeterSchema", () => {
    expect(() =>
      saveClosingMeterSchema.parse({
        shiftNumber: 1,
        businessDate: "2026-12-27",
        closingMeter: -1,
      }),
    ).toThrow();
  });

  it("validates meterCorrectionSchema requires reason", () => {
    expect(() =>
      meterCorrectionSchema.parse({ field: "CLOSING", newValue: 100, reason: "a" }),
    ).toThrow();
  });

  it("validates updateCaSettlementSchema requires at least one amount", () => {
    expect(() =>
      updateCaSettlementSchema.parse({ shiftNumber: 1, businessDate: "2026-12-27" }),
    ).toThrow();
  });

  it("validates closeDaySchema", () => {
    const ok = closeDaySchema.parse({ businessDate: "2026-12-27", shiftNumber: 2 });
    expect(ok.shiftNumber).toBe(2);
  });
});

describe("sales.service RBAC and invariants", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies CA from calling getSalesOverview", async () => {
    await expect(
      getSalesOverview(caCtx, { shiftNumber: 1, businessDate: "2026-12-27" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("denies CA from confirming a meter reading", async () => {
    await expect(confirmMeterReading(caCtx, "reading-1")).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects confirming a meter reading when closingMeter is null", async () => {
    mockTx.nozzleShiftReading.findFirst.mockResolvedValue({
      id: "reading-1",
      closingMeter: null,
      confirmedById: null,
      confirmedAt: null,
    });
    await expect(confirmMeterReading(ownerCtx, "reading-1")).rejects.toBeInstanceOf(ValidationError);
  });

  it("denies CA from adding fuel testing or closing day", async () => {
    await expect(
      addFuelTesting(caCtx, {
        nozzleId: "n1",
        shiftNumber: 1,
        businessDate: "2026-12-27",
        qty: 5,
        reason: "Calibration",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      closeDay(cashierCtx, { businessDate: "2026-12-27" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("denies CA from saving closing meter on another CA's nozzle", async () => {
    mockTx.nozzle.findFirst.mockResolvedValue({ id: "n1", fuelType: "MS", tankId: "t1", pump: { stationId: "station-1" } });
    mockTx.shiftInstance.findUnique.mockResolvedValue({ id: "s1", status: "OPEN" });
    mockTx.pumpAssignment.findFirst.mockResolvedValue({ id: "a1", caId: "emp-ca-OTHER" });

    await expect(
      saveClosingMeter(caCtx, "n1", {
        shiftNumber: 1,
        businessDate: "2026-12-27",
        closingMeter: 150,
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects saveClosingMeter when closingMeter < openingMeter", async () => {
    mockTx.nozzle.findFirst.mockResolvedValue({ id: "n1", fuelType: "MS", tankId: "t1", pump: { stationId: "station-1" } });
    mockTx.shiftInstance.findUnique.mockResolvedValue({ id: "s1", status: "OPEN" });
    mockTx.pumpAssignment.findFirst.mockResolvedValue({ id: "a1", caId: "emp-ca-1" });
    mockTx.nozzleShiftReading.findFirst.mockResolvedValue({
      id: "r1",
      openingMeter: 200,
      closingMeter: null,
      testingQty: 0,
      rate: 96,
    });
    mockTx.fuelPrice.findFirst.mockResolvedValue({ ratePerUnit: 96 });

    await expect(
      saveClosingMeter(ownerCtx, "n1", {
        shiftNumber: 1,
        businessDate: "2026-12-27",
        closingMeter: 150,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("creates MeterCorrection and AuditLog on correctMeterReading", async () => {
    mockTx.nozzleShiftReading.findFirst.mockResolvedValue({
      id: "r1",
      openingMeter: 100,
      closingMeter: 200,
      testingQty: 5,
      rate: 100,
    });
    mockTx.nozzleShiftReading.update.mockResolvedValue({
      id: "r1",
      openingMeter: 100,
      closingMeter: 250,
      testingQty: 5,
      rate: 100,
    });
    mockTx.meterCorrection.create.mockResolvedValue({ id: "corr-1" });
    mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

    const res = await correctMeterReading(ownerCtx, "r1", {
      field: "CLOSING",
      newValue: 250,
      reason: "Misread digit",
    });

    expect(res.grossLitres).toBe(150);
    expect(res.netLitres).toBe(145);
    expect(res.amount).toBe(14500);
    expect(mockTx.meterCorrection.create).toHaveBeenCalledTimes(1);
    expect(mockTx.auditLog.create).toHaveBeenCalledTimes(1);
  });

  it("updates CaShiftSettlement and recomputes cashExpected and balance", async () => {
    mockTx.employee.findFirst.mockResolvedValue({ id: "emp-ca-1", name: "CA One", empCode: "CA1" });
    mockTx.shiftInstance.findUnique.mockResolvedValue({ id: "s1", status: "OPEN" });
    mockTx.caShiftSettlement.findUnique.mockResolvedValue({
      id: "set-1",
      upiAmount: 100,
      cardAmount: 0,
      creditAmount: 500,
    });
    mockTx.caShiftSettlement.update.mockResolvedValue({
      id: "set-1",
      upiAmount: 1000,
      cardAmount: 500,
      creditAmount: 500,
    });
    mockTx.nozzleShiftReading.findMany.mockResolvedValue([
      { openingMeter: 100, closingMeter: 150, testingQty: 0, rate: 100 }, // 5000 sale
    ]);
    mockTx.caDeposit.findMany.mockResolvedValue([{ amount: 2500 }]);
    mockTx.auditLog.create.mockResolvedValue({ id: "audit-2" });

    const res = await updateCaSettlement(ownerCtx, "emp-ca-1", {
      shiftNumber: 1,
      businessDate: "2026-12-27",
      upiAmount: 1000,
      cardAmount: 500,
    });

    expect(res.totalSale).toBe(5000);
    expect(res.cashExpected).toBe(3000);
    expect(res.balance).toBe(500);
    expect(res.status).toBe("DUE");
  });
});

