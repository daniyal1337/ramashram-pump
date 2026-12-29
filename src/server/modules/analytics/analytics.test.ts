import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/server/modules/auth/rbac";
import { ForbiddenError } from "@/server/utils/errors";
import { analyticsOverviewQuerySchema } from "@/server/modules/analytics/analytics.schema";
import {
  computePeriodBounds,
  computeSharePercent,
  formatShortDate,
  getAnalyticsOverview,
  getInitials,
} from "@/server/modules/analytics/analytics.service";

const mockDb = {
  shiftInstance: {
    findFirst: vi.fn(),
    findMany: vi.fn(),
  },
  pump: {
    findMany: vi.fn(),
  },
  digitalPayment: {
    findMany: vi.fn(),
  },
  creditTransaction: {
    findMany: vi.fn(),
  },
  caDeposit: {
    findMany: vi.fn(),
  },
};

vi.mock("server-only", () => ({}));

vi.mock("@/server/db", () => ({
  getDb: () => mockDb,
}));

const ownerCtx: AuthContext = {
  userId: "user-owner",
  stationId: "station-1",
  role: "OWNER",
  employeeId: null,
  email: "owner@ramashram.in",
  fullName: "Owner",
  sessionId: "sess-1",
};

const cashierCtx: AuthContext = {
  userId: "user-cashier",
  stationId: "station-1",
  role: "CASHIER",
  employeeId: null,
  email: "cashier@ramashram.in",
  fullName: "Cashier",
  sessionId: "sess-2",
};

describe("analytics.schema", () => {
  it("applies default range=30d and fuel=ALL", () => {
    const parsed = analyticsOverviewQuerySchema.parse({});
    expect(parsed).toEqual({ range: "30d", fuel: "ALL", endDate: undefined });
  });

  it("rejects invalid range, fuel, and endDate", () => {
    expect(() => analyticsOverviewQuerySchema.parse({ range: "90d" })).toThrow();
    expect(() => analyticsOverviewQuerySchema.parse({ fuel: "CNG" })).toThrow();
    expect(() => analyticsOverviewQuerySchema.parse({ endDate: "29-12-2026" })).toThrow();
  });
});

describe("analytics pure helpers", () => {
  it("computes inclusive period bounds", () => {
    const bounds = computePeriodBounds("7d", "2026-12-29");
    expect(bounds.startDate).toBe("2026-12-23");
    expect(bounds.endDate).toBe("2026-12-29");
    expect(bounds.dayCount).toBe(7);
    expect(bounds.dates).toHaveLength(7);
  });

  it("formats short dates, initials, and safe share percentages", () => {
    expect(formatShortDate("2026-12-05")).toBe("5 Dec");
    expect(getInitials("Rahul Kumar")).toBe("RK");
    expect(getInitials("Ajay")).toBe("AJ");
    expect(computeSharePercent(25, 100)).toBe(25);
    expect(computeSharePercent(10, 0)).toBe(0);
  });
});

describe("getAnalyticsOverview", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("denies roles without analytics:read", async () => {
    await expect(
      getAnalyticsOverview(cashierCtx, { range: "7d", fuel: "ALL" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("returns empty overview with null bestSalesDay when no shifts exist", async () => {
    mockDb.shiftInstance.findMany.mockResolvedValue([]);
    mockDb.pump.findMany.mockResolvedValue([]);
    mockDb.digitalPayment.findMany.mockResolvedValue([]);
    mockDb.creditTransaction.findMany.mockResolvedValue([]);
    mockDb.caDeposit.findMany.mockResolvedValue([]);

    const result = await getAnalyticsOverview(ownerCtx, {
      range: "7d",
      fuel: "ALL",
      endDate: "2026-12-29",
    });

    expect(result.kpis).toEqual({
      periodRevenue: 0,
      fuelVolumeLitres: 0,
      averageDailySale: 0,
      bestSalesDay: null,
    });
    expect(result.revenueTrend).toHaveLength(7);
    expect(result.paymentMix.total).toBe(0);
    expect(result.paymentMix.cash.sharePercent).toBe(0);
    expect(result.topCaPerformance).toEqual([]);
  });

  it("scopes KPIs & trend by fuel while keeping other 5 breakdowns all-fuels, and deducts testingQty", async () => {
    mockDb.pump.findMany.mockResolvedValue([
      { id: "p1", number: 1, unitLabel: "Pump 1" },
      { id: "p2", number: 2, unitLabel: "Pump 2" },
    ]);
    mockDb.shiftInstance.findMany.mockResolvedValue([
      {
        businessDate: new Date("2026-12-28T00:00:00.000Z"),
        shiftNumber: 1,
        readings: [
          {
            openingMeter: 100,
            closingMeter: 205, // gross 105 - testing 5 = net 100L @ 100 = 10000
            testingQty: 5,
            rate: 100,
            nozzle: {
              fuelType: "MS",
              pump: { id: "p1", number: 1, unitLabel: "Pump 1", pumpType: "LIQUID" },
            },
            assignment: {
              ca: { id: "ca1", name: "Amit Singh", empCode: "RSS-CA-101" },
            },
          },
          {
            openingMeter: 50,
            closingMeter: 150, // net 100L @ 90 = 9000
            testingQty: 0,
            rate: 90,
            nozzle: {
              fuelType: "HSD",
              pump: { id: "p2", number: 2, unitLabel: "Pump 2", pumpType: "LIQUID" },
            },
            assignment: {
              ca: { id: "ca2", name: "Vikas Yadav", empCode: "RSS-CA-102" },
            },
          },
        ],
      },
    ]);
    mockDb.digitalPayment.findMany.mockResolvedValue([
      { channel: "PAYTM", amount: 5000 },
      { channel: "ICICI_PINELABS", amount: 3000 },
    ]);
    mockDb.creditTransaction.findMany.mockResolvedValue([{ amount: 1000 }]);
    mockDb.caDeposit.findMany.mockResolvedValue([{ amount: 10000 }]);

    const result = await getAnalyticsOverview(ownerCtx, {
      range: "7d",
      fuel: "MS",
      endDate: "2026-12-29",
    });

    // KPIs & trend are MS only (testing 5L deducted -> 100L, 10000 revenue)
    expect(result.kpis.periodRevenue).toBe(10000);
    expect(result.kpis.fuelVolumeLitres).toBe(100);
    expect(result.kpis.bestSalesDay).toEqual({ date: "2026-12-28", amount: 10000 });

    // Other 5 breakdowns include ALL fuels (MS 10000 + HSD 9000 = 19000)
    expect(result.paymentMix.total).toBe(19000);
    expect(result.paymentMix.cash.amount).toBe(10000);
    expect(result.paymentMix.upi.amount).toBe(5000);
    expect(result.paymentMix.card.amount).toBe(3000);
    expect(result.paymentMix.credit.amount).toBe(1000);

    expect(result.fuelVolumeMix.find((f) => f.fuelType === "MS")?.volumeLitres).toBe(100);
    expect(result.fuelVolumeMix.find((f) => f.fuelType === "HSD")?.volumeLitres).toBe(100);
    expect(result.shiftRevenue[0]?.amount).toBe(19000);
    expect(result.pumpRevenue[0]?.amount).toBe(10000);
    expect(result.pumpRevenue[1]?.amount).toBe(9000);

    expect(result.topCaPerformance[0]).toMatchObject({
      caId: "ca1",
      revenue: 10000,
      shareOfTopPercent: 100,
    });
    expect(result.topCaPerformance[1]).toMatchObject({
      caId: "ca2",
      revenue: 9000,
      shareOfTopPercent: 90,
    });

    // Verify stationId scoping was passed
    expect(mockDb.shiftInstance.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ stationId: "station-1" }),
      }),
    );
  });
});

