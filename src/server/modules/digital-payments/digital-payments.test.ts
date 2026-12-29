import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createDigitalPaymentSchema,
  digitalPaymentsQuerySchema,
} from "./digital-payments.schema";
import {
  buildDigitalPaymentsAggregates,
  resolveDigitalPaymentsPeriod,
} from "./digital-payments.service";

describe("digital-payments.schema", () => {
  it("parses valid overview query with defaults", () => {
    const parsed = digitalPaymentsQuerySchema.parse({});
    expect(parsed.mode).toBe("monthly");
    expect(parsed.channel).toBeUndefined();
  });

  it("normalizes empty channel string to undefined", () => {
    const parsed = digitalPaymentsQuerySchema.parse({
      mode: "daily",
      date: "2026-12-28",
      channel: "",
    });
    expect(parsed.channel).toBeUndefined();
  });

  it("rejects non-positive amount on create", () => {
    const res = createDigitalPaymentSchema.safeParse({
      channel: "PAYTM",
      amount: 0,
      date: "2026-12-28",
    });
    expect(res.success).toBe(false);
  });

  it("accepts valid create payload", () => {
    const parsed = createDigitalPaymentSchema.parse({
      channel: "XTRA_POWER",
      amount: 2500.5,
      shiftNumber: 2,
      date: "2026-12-28",
      time: "15:30",
      caId: "emp_1",
      referenceNo: "UTR123",
      note: "Fleet payment",
    });
    expect(parsed.channel).toBe("XTRA_POWER");
    expect(parsed.amount).toBe(2500.5);
    expect(parsed.shiftNumber).toBe(2);
  });
});

describe("resolveDigitalPaymentsPeriod", () => {
  it("resolves daily period", () => {
    const p = resolveDigitalPaymentsPeriod({
      mode: "daily",
      date: "2026-12-28",
    });
    expect(p.startDate).toBe("2026-12-28");
    expect(p.endDate).toBe("2026-12-28");
  });

  it("resolves Monday-Sunday weekly period", () => {
    // 2026-12-28 is a Monday
    const p = resolveDigitalPaymentsPeriod({
      mode: "weekly",
      date: "2026-12-30",
    });
    expect(p.startDate).toBe("2026-12-28");
    expect(p.endDate).toBe("2027-01-03");
  });

  it("resolves monthly period", () => {
    const p = resolveDigitalPaymentsPeriod({
      mode: "monthly",
      month: "2026-02",
    });
    expect(p.startDate).toBe("2026-02-01");
    expect(p.endDate).toBe("2026-02-28");
    expect(p.label).toBe("February 2026");
  });
});

describe("buildDigitalPaymentsAggregates", () => {
  it("aggregates daily mode by shift 1, 2, 3 with share percentages", () => {
    const period = resolveDigitalPaymentsPeriod({
      mode: "daily",
      date: "2026-12-28",
    });
    const result = buildDigitalPaymentsAggregates(period, [
      {
        businessDate: new Date("2026-12-28T00:00:00.000Z"),
        shiftNumber: 1,
        channel: "PAYTM",
        amount: 750,
      },
      {
        businessDate: new Date("2026-12-28T00:00:00.000Z"),
        shiftNumber: 2,
        channel: "ICICI_PINELABS",
        amount: 250,
      },
    ]);

    expect(result.summary.totalAmount).toBe(1000);
    expect(result.summary.entryCount).toBe(2);
    expect(result.summary.channels.paytm.sharePercent).toBe(75);
    expect(result.summary.channels.iciciPinelabs.sharePercent).toBe(25);
    expect(result.breakdown.rows).toHaveLength(3);
    expect(result.breakdown.totals.total).toBe(1000);
  });

  it("aggregates weekly mode by date", () => {
    const period = resolveDigitalPaymentsPeriod({
      mode: "weekly",
      date: "2026-12-28",
    });
    const result = buildDigitalPaymentsAggregates(period, [
      {
        businessDate: new Date("2026-12-28T00:00:00.000Z"),
        shiftNumber: 1,
        channel: "MISC",
        amount: 500,
      },
    ]);

    expect(result.breakdown.rows).toHaveLength(7);
    expect(result.breakdown.totals.misc).toBe(500);
    expect(result.breakdown.totals.total).toBe(500);
  });
});

