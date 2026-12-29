import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  dailySheetDateQuerySchema,
  dailySheetSyncBodySchema,
  upsertDailySheetSchema,
} from "./daily-sheet.schema";
import {
  buildNozzleSection,
  computeDailySheetPayload,
  dailySheetPayloadToCsv,
} from "./daily-sheet.service";

const sampleRawData = {
  date: "2026-12-29",
  managerName: "Rajesh Malhotra",
  fuelRates: { MS: 100, XP95: 110, HSD: 90, CNG: 85 },
  tanks: {
    tankA: { dip: 10000, stock: 9500 },
    tankB: { dip: 8000, stock: 8000 },
    tankD: { dip: 5000, stock: 4500 },
    xp95: { dip: 4000, stock: 4000 },
    hsd: { dip: 12000, stock: 11500 },
  },
  nozzleRows: {
    MS: [
      { nozzleId: "n1", label: "MS-1", opening: 1000, closing: 1150 },
      { nozzleId: "n2", label: "MS-2", opening: 2000, closing: 2100 },
    ],
    XP95: [{ nozzleId: "n3", label: "XP95-1", opening: 500, closing: 550 }],
    HSD: [{ nozzleId: "n4", label: "HSD-1", opening: 300, closing: 400 }],
    CNG: [{ nozzleId: "n5", label: "CNG-1", opening: 100, closing: 120 }],
  },
  testing: { MS: 10, XP95: 5, HSD: 0, CNG: 0 },
  supply: { ms: { A: 5, B: 0, D: 0 }, xp95: { C: 0 }, hsd: 10 },
  creditSales: 5000,
  expenses: 1000,
  cashDeposit: 20000,
  digitalPayments: {
    paytm: 3000,
    paytmCard: 1000,
    ags: 500,
    pinelabs: 1500,
    xtraPower: 0,
    other: 0,
  },
  lubes: [
    { productId: "l1", name: "Servo 4T 1 Ltr", opening: 10, closing: 8, rate: 350 },
    { productId: "l2", name: "MG Super 1 Ltr", opening: null, closing: null, rate: 335 },
  ],
};

describe("daily-sheet schemas", () => {
  it("validates YYYY-MM-DD dates and rejects invalid calendar dates", () => {
    expect(dailySheetDateQuerySchema.parse({ date: "2026-12-29" }).date).toBe("2026-12-29");
    expect(dailySheetSyncBodySchema.parse({ date: "2026-02-28" }).date).toBe("2026-02-28");
    expect(() => dailySheetSyncBodySchema.parse({ date: "2026-02-30" })).toThrow();
    expect(() => dailySheetSyncBodySchema.parse({ date: "29-12-2026" })).toThrow();
  });

  it("applies defaults for upsertDailySheetSchema", () => {
    const parsed = upsertDailySheetSchema.parse({ date: "2026-12-29" });
    expect(parsed.autoLinkDigitalToCreditCard).toBe(true);
    expect(parsed.puc).toBe(0);
    expect(parsed.lastBalance).toBe(0);
    expect(parsed.customersDepositTyre).toBe(0);
  });
});

describe("daily-sheet calculations", () => {
  it("computes nozzle differences, testing deduction, and net sales", () => {
    const section = buildNozzleSection(sampleRawData.nozzleRows.MS, 10);
    expect(section.rows[0]?.difference).toBe(150);
    expect(section.rows[1]?.difference).toBe(100);
    expect(section.totalSale).toBe(250);
    expect(section.testing).toBe(10);
    expect(section.netSale).toBe(240);
  });

  it("computes full daily sheet payload with auto-linked digital payments", () => {
    const payload = computeDailySheetPayload("live", sampleRawData);

    // MS net: 240 * 100 = 24000
    // XP95 net: 45 * 110 = 4950
    // HSD net: 100 * 90 = 9000
    // CNG net: 20 * 85 = 1700
    // Lubes: (10 - 8) * 350 = 700
    // Gross: 24000 + 4950 + 9000 + 1700 + 700 = 40350
    expect(payload.source).toBe("live");
    expect(payload.kpis.msXp95NetLitres).toBe(285);
    expect(payload.kpis.hsdNetLitres).toBe(100);
    expect(payload.kpis.cngNetKg).toBe(20);
    expect(payload.kpis.lubesTotal).toBe(700);
    expect(payload.kpis.grossTotal).toBe(40350);
    expect(payload.kpis.digitalCardTotal).toBe(6000);
    expect(payload.salesParticulars.creditCard).toBe(6000);
    // balNextSm = 40350 - 5000 - 6000 - 1000 - 20000 = 8350
    expect(payload.kpis.balNextSm).toBe(8350);
    expect(payload.tankStocks.msTotal).toBe(22000);
  });

  it("does not link digital total to creditCard when autoLinkDigitalToCreditCard is false", () => {
    const payload = computeDailySheetPayload("saved", sampleRawData, {
      id: "ds-1",
      version: 2,
      locked: false,
      autoLinkDigitalToCreditCard: false,
      puc: 200,
      lastBalance: 500,
      customersDepositTyre: 300,
      customersDepositTyreNote: "Tyre advance",
    });

    expect(payload.source).toBe("saved");
    expect(payload.salesParticulars.creditCard).toBe(0);
    expect(payload.salesParticulars.grossTotal).toBe(41350);
    expect(payload.kpis.balNextSm).toBe(15350);
  });

  it("generates valid CSV with header, rates, and particulars", () => {
    const payload = computeDailySheetPayload("live", sampleRawData);
    const csv = dailySheetPayloadToCsv(payload);
    expect(csv).toContain("RAMASHRAM SERVICE STATION - DAILY SHEET");
    expect(csv).toContain("2026-12-29");
    expect(csv).toContain("GROSS TOTAL");
    expect(csv).toContain("40350");
  });
});

