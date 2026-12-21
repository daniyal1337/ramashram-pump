import { describe, expect, it } from "vitest";
import { computeSettlement, type SettlementInput } from "@/lib/domain/ca-settlement";
import type { CAHandoverReading } from "@/data/types";

const readings: CAHandoverReading[] = [
  { nozzleId: "P1N1", fuel: "MS", opening: 1000, closing: 1100, litres: 100, rate: 100, amount: 0 },
  { nozzleId: "P1N2", fuel: "HSD", opening: 500, closing: 550, litres: 50, rate: 90, amount: 0 },
];

const base: SettlementInput = {
  accountType: "BA",
  testing: [],
  cashDeposit: 0,
  digital: 0,
  cashPayable: 0,
  lubricantSales: 0,
  creditRecovery: 0,
  creditSales: 0,
  nfrPuc: 0,
  nfrStore: 0,
};

describe("computeSettlement", () => {
  it("nets testing per nozzle and splits it by kind", () => {
    const r = computeSettlement(readings, {
      ...base,
      testing: [
        { nozzleId: "P1N1", kind: "tank", qty: 5 },
        { nozzleId: "P1N2", kind: "customer", qty: 2 },
      ],
    });
    expect(r.totalLitres).toBe(143);
    expect(r.salesAmount).toBe(95 * 100 + 48 * 90);
    expect(r.tankTesting).toBe(5);
    expect(r.customerTesting).toBe(2);
  });

  it("basic account: shortage is sales minus everything received", () => {
    const r = computeSettlement(readings, {
      ...base,
      cashDeposit: 8000,
      digital: 3000,
      cashPayable: 3000,
    });
    expect(r.totalDue).toBe(14500);
    expect(r.shortage).toBe(500);
  });

  it("basic account ignores cashier-only fields", () => {
    const r = computeSettlement(readings, { ...base, lubricantSales: 999, creditSales: 50 });
    expect(r.totalDue).toBe(14500);
  });

  it("cashier account adds lubes, recovery, NFR and subtracts credit sales", () => {
    const r = computeSettlement(readings, {
      ...base,
      accountType: "CA",
      lubricantSales: 500,
      creditRecovery: 1000,
      nfrPuc: 100,
      nfrStore: 200,
      creditSales: 2000,
      cashDeposit: 14300,
    });
    expect(r.totalDue).toBe(14500 + 500 + 1000 + 100 + 200 - 2000);
    expect(r.shortage).toBe(0);
  });

  it("flags testing larger than the fuel sold on a nozzle", () => {
    const r = computeSettlement(readings, {
      ...base,
      testing: [{ nozzleId: "P1N2", kind: "tank", qty: 60 }],
    });
    expect(r.overTested).toBe("P1N2");
  });
});
