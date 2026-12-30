import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({
  getDb: vi.fn(),
}));

import {
  dashboardNotificationsQuerySchema,
  dashboardOverviewQuerySchema,
} from "./dashboard.schema";
import {
  computeTankStatus,
  formatShortDate,
  resolveChartWindow,
} from "./dashboard.service";

describe("dashboard.schema", () => {
  it("accepts default overview query", () => {
    const parsed = dashboardOverviewQuerySchema.parse({});
    expect(parsed.range).toBe("7d");
    expect(parsed.series).toBe("sales_trend");
  });

  it("rejects custom range without from/to", () => {
    expect(() =>
      dashboardOverviewQuerySchema.parse({ range: "custom" }),
    ).toThrow();
  });

  it("rejects custom range where from > to", () => {
    expect(() =>
      dashboardOverviewQuerySchema.parse({
        range: "custom",
        from: "2026-12-20",
        to: "2026-12-10",
      }),
    ).toThrow();
  });

  it("accepts valid custom range", () => {
    const parsed = dashboardOverviewQuerySchema.parse({
      range: "custom",
      from: "2026-12-01",
      to: "2026-12-15",
      series: "payment_split",
      shiftNumber: "2",
    });
    expect(parsed.shiftNumber).toBe(2);
    expect(parsed.series).toBe("payment_split");
  });

  it("parses notifications query with default limit", () => {
    const parsed = dashboardNotificationsQuerySchema.parse({});
    expect(parsed.limit).toBe(25);
  });
});

describe("dashboard.service helpers", () => {
  it("formats short dates", () => {
    expect(formatShortDate("2026-12-29")).toBe("29 Dec");
    expect(formatShortDate("2026-01-05")).toBe("5 Jan");
  });

  it("resolves 7d and today chart windows", () => {
    const today = resolveChartWindow("today", "2026-12-29");
    expect(today.dates).toEqual(["2026-12-29"]);

    const week = resolveChartWindow("7d", "2026-12-29");
    expect(week.startDate).toBe("2026-12-23");
    expect(week.endDate).toBe("2026-12-29");
    expect(week.dates).toHaveLength(7);
  });

  it("computes tank status thresholds", () => {
    expect(computeTankStatus(15000, 20000, 3000)).toBe("OK");
    expect(computeTankStatus(4000, 20000, 4500)).toBe("LOW");
    expect(computeTankStatus(1000, 20000, 3000)).toBe("CRITICAL");
  });
});

