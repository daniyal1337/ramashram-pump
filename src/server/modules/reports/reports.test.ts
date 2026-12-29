import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  computeExpectedDrawerCash,
  formatDailyStatementCsv,
  UNCONFIRMED_METERS_CLOSE_ERROR,
  validateShiftsReadyToClose,
  type DailyStatementPayload,
} from "./reports.service";

describe("reports module helpers", () => {
  it("computes expected drawer cash accurately", () => {
    const result = computeExpectedDrawerCash({
      openingCash: 10000,
      confirmedCaCash: 50000,
      cashAdded: 2000,
      withdrawn: 5000,
      bankDeposits: 30000,
      cashExpenses: 1500,
      transfers: -500,
    });
    expect(result).toBe(25000);
  });

  it("rejects closing day if any shift is missing", () => {
    const res = validateShiftsReadyToClose([
      {
        shiftCode: "S1",
        readings: [{ confirmedAt: new Date(), nozzle: { isActive: true } }],
      },
      {
        shiftCode: "S2",
        readings: [{ confirmedAt: new Date(), nozzle: { isActive: true } }],
      },
    ]);
    expect(res).toEqual({ ok: false, reason: UNCONFIRMED_METERS_CLOSE_ERROR });
  });

  it("rejects closing day if any active meter reading is unconfirmed", () => {
    const now = new Date();
    const res = validateShiftsReadyToClose([
      {
        shiftCode: "S1",
        readings: [{ confirmedAt: now, nozzle: { isActive: true } }],
      },
      {
        shiftCode: "S2",
        readings: [{ confirmedAt: null, nozzle: { isActive: true } }],
      },
      {
        shiftCode: "S3",
        readings: [{ confirmedAt: now, nozzle: { isActive: true } }],
      },
    ]);
    expect(res).toEqual({ ok: false, reason: UNCONFIRMED_METERS_CLOSE_ERROR });
  });

  it("allows closing day when all active meters in S1, S2, S3 are confirmed", () => {
    const now = new Date();
    const res = validateShiftsReadyToClose([
      {
        shiftCode: "S1",
        readings: [
          { confirmedAt: now, nozzle: { isActive: true } },
          { confirmedAt: null, nozzle: { isActive: false } },
        ],
      },
      {
        shiftCode: "S2",
        readings: [{ confirmedAt: now, nozzle: { isActive: true } }],
      },
      {
        shiftCode: "S3",
        readings: [{ confirmedAt: now, nozzle: { isActive: true } }],
      },
    ]);
    expect(res).toEqual({ ok: true });
  });

  it("formats daily statement CSV with all required sections", () => {
    const sample: DailyStatementPayload = {
      stationHeader: {
        name: "Ramashram Service Station",
        address: "Main Road",
        phone: "9999999999",
        gstin: "07AAAAA0000A1Z5",
        dealerCode: "IOCL-123",
        date: "2026-12-29",
        dayStatus: "CLOSED",
      },
      salesSummary: {
        totalSaleAmount: 100000,
        totalVolumeLitres: 1000,
        cashSaleAmount: 40000,
        testingLitres: 10,
        byFuel: [
          {
            fuelType: "MS",
            label: "MS Petrol",
            netLitres: 600,
            rate: 100,
            saleValue: 60000,
          },
        ],
        byPaymentMode: { cash: 40000, upi: 30000, card: 20000, credit: 10000 },
      },
      tankStock: [
        {
          id: "t1",
          code: "ms1",
          name: "MS Tank 1",
          fuelType: "MS",
          openingLitres: 5000,
          receivedLitres: 0,
          soldLitres: 600,
          testingLitres: 10,
          bookStockLitres: 4400,
          physicalDipLitres: 4390,
          variationLitres: -10,
        },
      ],
      caAccountability: [
        {
          caId: "ca1",
          name: "Raju",
          empCode: "RSS-CA-101",
          netSale: 60000,
          upiPlusCard: 30000,
          credit: 10000,
          cashDeposited: 20000,
          balance: 0,
        },
      ],
      cashDrawer: {
        openingCash: 5000,
        confirmedCaCash: 20000,
        cashAdded: 0,
        withdrawn: 0,
        bankDeposits: 10000,
        cashExpenses: 500,
        transfers: 0,
        expectedDrawerCash: 14500,
        physicalCash: null,
      },
      expensesAndCredit: {
        todayExpensesCount: 1,
        todayExpensesAmount: 500,
        creditSalesToday: 10000,
        totalCustomerOutstanding: 50000,
        overLimitCustomers: [
          { id: "c1", name: "ABC Transport", balance: 60000, creditLimit: 50000 },
        ],
      },
    };

    const csv = formatDailyStatementCsv(sample);
    expect(csv).toContain("DAILY STATEMENT");
    expect(csv).toContain("SALES SUMMARY");
    expect(csv).toContain("TANK STOCK");
    expect(csv).toContain("CA ACCOUNTABILITY");
    expect(csv).toContain("CASH DRAWER");
    expect(csv).toContain("EXPENSES & CREDIT");
    expect(csv).toContain("OVER-LIMIT CUSTOMERS");
    expect(csv).toContain("ABC Transport");
  });
});

