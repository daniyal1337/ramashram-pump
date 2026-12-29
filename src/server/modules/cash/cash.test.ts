import { describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/server/modules/auth/rbac";
import {
  cashDenominationsSchema,
  cashOverviewQuerySchema,
  createCaDepositSchema,
  createDrawerEntrySchema,
  reconcileDrawerSchema,
  rejectDepositSchema,
  reverseDrawerEntrySchema,
} from "./cash.schema";

vi.mock("server-only", () => ({}));

import {
  calculateDenominations,
  computeDrawerBreakdownAndInventory,
  drawerEntrySignedAmount,
  resolveAmountAndDenominations,
  reverseDrawerEntry,
  reconcileDrawer,
  recordCaDeposit,
  recordDrawerEntry,
  confirmCaDeposit,
  rejectCaDeposit,
} from "./cash.service";

const ownerCtx: AuthContext = {
  userId: "u-owner",
  stationId: "st-1",
  role: "OWNER",
  employeeId: null,
  email: "owner@test.com",
  fullName: "Owner",
  sessionId: "sess-1",
};

const managerCtx: AuthContext = {
  ...ownerCtx,
  userId: "u-mgr",
  role: "MANAGER",
};

const cashierCtx: AuthContext = {
  ...ownerCtx,
  userId: "u-cashier",
  role: "CASHIER",
  employeeId: "emp-cashier",
};

const caCtx: AuthContext = {
  ...ownerCtx,
  userId: "u-ca",
  role: "CA",
  employeeId: "emp-ca-1",
};

describe("cash.schema validation", () => {
  it("validates businessDate format", () => {
    expect(cashOverviewQuerySchema.parse({ businessDate: "2026-12-28" })).toEqual({
      businessDate: "2026-12-28",
    });
    expect(() => cashOverviewQuerySchema.parse({ businessDate: "28-12-2026" })).toThrow();
  });

  it("defaults omitted denominations to 0", () => {
    const parsed = cashDenominationsSchema.parse({ "500": 2, "100": 3 });
    expect(parsed).toEqual({
      "500": 2,
      "200": 0,
      "100": 3,
      "50": 0,
      "20": 0,
      "10": 0,
      "5c": 0,
      "2c": 0,
      "1c": 0,
    });
  });

  it("requires denominations or amount on drawer entry", () => {
    expect(() =>
      createDrawerEntrySchema.parse({
        businessDate: "2026-12-28",
        entryType: "CASH_ADDED",
      }),
    ).toThrow();
    expect(
      createDrawerEntrySchema.parse({
        businessDate: "2026-12-28",
        entryType: "CASH_ADDED",
        amount: 1500,
      }).amount,
    ).toBe(1500);
  });

  it("requires reason length >= 3 for reversal and reject", () => {
    expect(() => reverseDrawerEntrySchema.parse({ reason: "no" })).toThrow();
    expect(reverseDrawerEntrySchema.parse({ reason: "Duplicate entry" }).reason).toBe(
      "Duplicate entry",
    );
    expect(() => rejectDepositSchema.parse({ reason: "x" })).toThrow();
  });

  it("requires denominations or physicalCash for reconcile", () => {
    expect(() =>
      reconcileDrawerSchema.parse({ businessDate: "2026-12-28" }),
    ).toThrow();
    expect(
      reconcileDrawerSchema.parse({
        businessDate: "2026-12-28",
        physicalCash: 5000,
      }).physicalCash,
    ).toBe(5000);
  });

  it("validates CA deposit shiftNumber 1..3", () => {
    expect(() =>
      createCaDepositSchema.parse({
        caId: "emp-ca-1",
        shiftNumber: 4,
        businessDate: "2026-12-28",
        depositType: "CASH",
        amount: 1000,
      }),
    ).toThrow();
  });
});

describe("cash denomination calculations", () => {
  it("computes totalPieces and calculatedCash across all 9 denominations", () => {
    const res = calculateDenominations({
      "500": 4,
      "200": 2,
      "100": 3,
      "50": 1,
      "20": 2,
      "10": 1,
      "5c": 2,
      "2c": 3,
      "1c": 4,
    });
    expect(res.totalPieces).toBe(22);
    expect(res.calculatedCash).toBe(2000 + 400 + 300 + 50 + 40 + 10 + 10 + 6 + 4);
  });

  it("rejects mismatch between denominations and explicit amount", () => {
    expect(() =>
      resolveAmountAndDenominations(
        {
          "500": 2,
          "200": 0,
          "100": 0,
          "50": 0,
          "20": 0,
          "10": 0,
          "5c": 0,
          "2c": 0,
          "1c": 0,
        },
        900,
      ),
    ).toThrow(/does not match/);
  });

  it("accepts matching denominations and explicit amount", () => {
    const res = resolveAmountAndDenominations(
      {
        "500": 2,
        "200": 0,
        "100": 0,
        "50": 0,
        "20": 0,
        "10": 0,
        "5c": 0,
        "2c": 0,
        "1c": 0,
      },
      1000,
    );
    expect(res.amount).toBe(1000);
    expect(res.totalPieces).toBe(2);
  });
});

describe("cash drawer breakdown & signed amounts", () => {
  it("applies correct sign per entry type", () => {
    expect(drawerEntrySignedAmount("OPENING", 1000)).toBe(1000);
    expect(drawerEntrySignedAmount("CA_CASH", 500)).toBe(500);
    expect(drawerEntrySignedAmount("CASH_ADDED", 200)).toBe(200);
    expect(drawerEntrySignedAmount("TRANSFER_IN", 300)).toBe(300);
    expect(drawerEntrySignedAmount("WITHDRAWN", 100)).toBe(-100);
    expect(drawerEntrySignedAmount("BANK_DEPOSIT", 400)).toBe(-400);
    expect(drawerEntrySignedAmount("CASH_EXPENSE", 50)).toBe(-50);
    expect(drawerEntrySignedAmount("TRANSFER_OUT", 150)).toBe(-150);
  });

  it("excludes reversed entries from breakdown and net expected cash", () => {
    const { breakdown, noteInventory } = computeDrawerBreakdownAndInventory([
      {
        id: "e1",
        entryType: "OPENING",
        amount: 5000,
        denominations: { "500": 10 },
        reversesEntryId: null,
      },
      {
        id: "e2",
        entryType: "CA_CASH",
        amount: 2000,
        denominations: { "500": 4 },
        reversesEntryId: null,
      },
      {
        id: "e3",
        entryType: "CASH_EXPENSE",
        amount: 500,
        denominations: { "500": 1 },
        reversesEntryId: null,
      },
      {
        id: "e4",
        entryType: "REVERSAL",
        amount: 500,
        denominations: { "500": 1 },
        reversesEntryId: "e3",
      },
    ]);

    expect(breakdown.openingCash).toBe(5000);
    expect(breakdown.caCashReceived).toBe(2000);
    expect(breakdown.cashExpenses).toBe(0);
    expect(breakdown.expectedCash).toBe(7000);
    expect(noteInventory.totalPieces).toBe(14);
    expect(noteInventory.totalAmount).toBe(7000);
  });
});

describe("cash RBAC & CA self-scoping", () => {
  it("blocks MANAGER from drawer mutations, reversal, and deposit confirm/reject", async () => {
    await expect(
      recordDrawerEntry(managerCtx, {
        businessDate: "2026-12-28",
        entryType: "CASH_ADDED",
        amount: 100,
      }),
    ).rejects.toThrow(/lacks permission/);

    await expect(
      reverseDrawerEntry(managerCtx, "e1", { reason: "mistake" }),
    ).rejects.toThrow(/lacks permission/);

    await expect(
      reconcileDrawer(managerCtx, {
        businessDate: "2026-12-28",
        physicalCash: 1000,
      }),
    ).rejects.toThrow(/lacks permission/);

    await expect(confirmCaDeposit(managerCtx, "d1")).rejects.toThrow(/lacks permission/);
    await expect(
      rejectCaDeposit(managerCtx, "d1", { reason: "invalid" }),
    ).rejects.toThrow(/lacks permission/);
  });

  it("blocks CASHIER from drawer reversal (OWNER only)", async () => {
    await expect(
      reverseDrawerEntry(cashierCtx, "e1", { reason: "mistake" }),
    ).rejects.toThrow(/lacks permission/);
  });

  it("blocks CA from submitting deposit for another CA", async () => {
    await expect(
      recordCaDeposit(caCtx, {
        caId: "emp-ca-other",
        shiftNumber: 1,
        businessDate: "2026-12-28",
        depositType: "CASH",
        amount: 1000,
      }),
    ).rejects.toThrow(/own account/);
  });
});

