import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createCreditCustomerSchema,
  createCreditPaymentSchema,
  createCreditSaleSchema,
  creditOverviewQuerySchema,
  reverseCreditTxSchema,
  statementQuerySchema,
} from "./credit.schema";
import {
  deriveCustomerStatus,
  resolveStatementPeriod,
  signedTxDelta,
} from "./credit.service";

describe("credit.schema", () => {
  it("parses overview query with defaults", () => {
    const parsed = creditOverviewQuerySchema.parse({});
    expect(parsed.status).toBe("ALL");
  });

  it("rejects invalid status filter", () => {
    expect(() => creditOverviewQuerySchema.parse({ status: "UNKNOWN" })).toThrow();
  });

  it("parses createCreditCustomerSchema with comma-separated vehicles", () => {
    const parsed = createCreditCustomerSchema.parse({
      name: "Sharma Transport",
      vehicleNumbers: "mh12ab1234, mh14cd5678",
    });
    expect(parsed.vehicleNumbers).toEqual(["MH12AB1234", "MH14CD5678"]);
    expect(parsed.openingBalance).toBe(0);
    expect(parsed.creditLimit).toBe(50000);
  });

  it("parses createCreditCustomerSchema with string array vehicles", () => {
    const parsed = createCreditCustomerSchema.parse({
      name: "Verma Fleet",
      vehicleNumbers: ["up16aa0001", "  "],
      openingBalance: 1000,
      creditLimit: 75000,
    });
    expect(parsed.vehicleNumbers).toEqual(["UP16AA0001"]);
    expect(parsed.openingBalance).toBe(1000);
    expect(parsed.creditLimit).toBe(75000);
  });

  it("validates createCreditSaleSchema positive qty and rate", () => {
    expect(() =>
      createCreditSaleSchema.parse({
        customerId: "c1",
        businessDate: "2026-12-28",
        fuelType: "HSD",
        qty: 0,
        rate: 90,
      }),
    ).toThrow();

    const parsed = createCreditSaleSchema.parse({
      customerId: "c1",
      businessDate: "2026-12-28",
      fuelType: "HSD",
      qty: 50,
      rate: 92.5,
      vehicleNo: "UP16XX1234",
    });
    expect(parsed.qty).toBe(50);
    expect(parsed.rate).toBe(92.5);
  });

  it("validates createCreditPaymentSchema method", () => {
    expect(() =>
      createCreditPaymentSchema.parse({
        customerId: "c1",
        businessDate: "2026-12-28",
        amount: 5000,
        method: "CRYPTO",
      }),
    ).toThrow();

    const parsed = createCreditPaymentSchema.parse({
      customerId: "c1",
      businessDate: "2026-12-28",
      amount: 5000,
      method: "CASH",
    });
    expect(parsed.method).toBe("CASH");
  });

  it("requires reason in reverseCreditTxSchema", () => {
    expect(() => reverseCreditTxSchema.parse({ reason: "x" })).toThrow();
    const parsed = reverseCreditTxSchema.parse({ reason: "Duplicate entry" });
    expect(parsed.reason).toBe("Duplicate entry");
  });

  it("requires from and to for custom statement period", () => {
    expect(() => statementQuerySchema.parse({ period: "custom" })).toThrow();
    const parsed = statementQuerySchema.parse({
      period: "custom",
      from: "2026-12-01",
      to: "2026-12-28",
    });
    expect(parsed.from).toBe("2026-12-01");
    expect(parsed.to).toBe("2026-12-28");
  });
});

describe("credit.service pure helpers", () => {
  it("computes signedTxDelta for SALE, PAYMENT, and REVERSAL", () => {
    expect(signedTxDelta({ txType: "SALE", amount: 1000 })).toBe(1000);
    expect(signedTxDelta({ txType: "PAYMENT", amount: 400 })).toBe(-400);
    expect(
      signedTxDelta({
        txType: "REVERSAL",
        amount: 1000,
        reversesTx: { txType: "SALE" },
      }),
    ).toBe(-1000);
    expect(
      signedTxDelta({
        txType: "REVERSAL",
        amount: 400,
        reversesTx: { txType: "PAYMENT" },
      }),
    ).toBe(400);
  });

  it("derives customer credit status accurately", () => {
    const ref = new Date("2026-12-28T00:00:00.000Z");

    expect(
      deriveCustomerStatus({
        outstanding: 0,
        creditLimit: 50000,
        referenceDate: ref,
        lastActivityAt: null,
        sinceDate: null,
      }),
    ).toBe("PAID");

    expect(
      deriveCustomerStatus({
        outstanding: 60000,
        creditLimit: 50000,
        referenceDate: ref,
        lastActivityAt: new Date("2026-12-27T00:00:00.000Z"),
        sinceDate: null,
      }),
    ).toBe("LIMIT_EXCEEDED");

    expect(
      deriveCustomerStatus({
        outstanding: 10000,
        creditLimit: 50000,
        referenceDate: ref,
        lastActivityAt: new Date("2026-11-01T00:00:00.000Z"),
        sinceDate: null,
      }),
    ).toBe("OVERDUE");

    expect(
      deriveCustomerStatus({
        outstanding: 10000,
        creditLimit: 50000,
        referenceDate: ref,
        lastActivityAt: new Date("2026-12-20T00:00:00.000Z"),
        sinceDate: null,
      }),
    ).toBe("PENDING");
  });

  it("rejects inverted custom statement range", () => {
    expect(() =>
      resolveStatementPeriod({
        period: "custom",
        from: "2026-12-28",
        to: "2026-12-01",
      }),
    ).toThrow();
  });
});

