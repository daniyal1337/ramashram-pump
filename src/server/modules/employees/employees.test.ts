import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  caOverviewQuerySchema,
  caProfileQuerySchema,
  createEmployeeUniformSchema,
  createSalaryPaymentSchema,
  updateEmployeeStatusSchema,
  updateEmployeeUniformSchema,
  uploadEmployeeDocumentSchema,
  verifyEmployeeDocumentSchema,
} from "./employees.schema";
import {
  computeAttendancePay,
  computeMonthDateRange,
  computeNetSalary,
  computeReadingSales,
  mapEmployeeDocuments,
} from "./employees.service";

describe("employees.schema", () => {
  it("parses caOverviewQuerySchema with optional filters", () => {
    const parsed = caOverviewQuerySchema.parse({
      shiftNumber: "2",
      businessDate: "2026-12-29",
      search: "  Ramesh  ",
    });
    expect(parsed.shiftNumber).toBe(2);
    expect(parsed.businessDate).toBe("2026-12-29");
    expect(parsed.search).toBe("Ramesh");
  });

  it("rejects invalid shiftNumber in caOverviewQuerySchema", () => {
    expect(() => caOverviewQuerySchema.parse({ shiftNumber: 4 })).toThrow();
  });

  it("validates caProfileQuerySchema date and month formats", () => {
    const parsed = caProfileQuerySchema.parse({
      businessDate: "2026-12-29",
      month: "2026-12",
    });
    expect(parsed.businessDate).toBe("2026-12-29");
    expect(parsed.month).toBe("2026-12");

    expect(() => caProfileQuerySchema.parse({ month: "12-2026" })).toThrow();
  });

  it("requires at least one of onLeave or status in updateEmployeeStatusSchema", () => {
    expect(() => updateEmployeeStatusSchema.parse({})).toThrow();
    expect(
      updateEmployeeStatusSchema.parse({ onLeave: true }),
    ).toEqual({ onLeave: true });
    expect(
      updateEmployeeStatusSchema.parse({ status: "INACTIVE" }),
    ).toEqual({ status: "INACTIVE" });
  });

  it("validates createSalaryPaymentSchema positive amount and method", () => {
    expect(() =>
      createSalaryPaymentSchema.parse({
        month: "2026-12",
        amount: 0,
        method: "UPI",
      }),
    ).toThrow();

    expect(() =>
      createSalaryPaymentSchema.parse({
        month: "2026-12",
        amount: 12000,
        method: "CARD",
      }),
    ).toThrow();

    const parsed = createSalaryPaymentSchema.parse({
      month: "2026-12",
      amount: 12000,
      method: "BANK_TRANSFER",
      referenceNo: "UTR123456",
    });
    expect(parsed.amount).toBe(12000);
    expect(parsed.method).toBe("BANK_TRANSFER");
  });

  it("validates uploadEmployeeDocumentSchema and verifyEmployeeDocumentSchema", () => {
    const uploaded = uploadEmployeeDocumentSchema.parse({
      docType: "Aadhaar Card",
      fileName: "aadhaar.pdf",
      fileUrl: "https://example.com/docs/aadhaar.pdf",
    });
    expect(uploaded.docType).toBe("Aadhaar Card");

    expect(() =>
      uploadEmployeeDocumentSchema.parse({
        docType: "Passport",
        fileName: "p.pdf",
        fileUrl: "https://example.com/p.pdf",
      }),
    ).toThrow();

    expect(verifyEmployeeDocumentSchema.parse({ verified: true })).toEqual({
      verified: true,
    });
  });

  it("validates createEmployeeUniformSchema and updateEmployeeUniformSchema", () => {
    const issued = createEmployeeUniformSchema.parse({
      itemName: "Shirt",
      size: "L",
      quantity: 2,
      issuedAt: "2026-12-29",
    });
    expect(issued.quantity).toBe(2);
    expect(issued.itemName).toBe("Shirt");

    expect(() => updateEmployeeUniformSchema.parse({})).toThrow();
    expect(
      updateEmployeeUniformSchema.parse({
        returnedAt: "2026-12-30",
        condition: "Good",
      }),
    ).toEqual({
      returnedAt: "2026-12-30",
      condition: "Good",
    });
  });
});

describe("employees.service pure helpers", () => {
  it("computes 30-day attendance pay accurately", () => {
    expect(computeAttendancePay(15000, 26)).toBe(13000);
    expect(computeAttendancePay(18000, 30)).toBe(18000);
    expect(computeAttendancePay(10000, 0)).toBe(0);
  });

  it("computes net salary payable from attendance pay, incentives, and deductions", () => {
    const result = computeNetSalary({
      monthlyGross: 15000,
      daysPresent: 28,
      incentivesAndBonus: 1000,
      advanceAndDeductions: 2500,
    });
    expect(result.attendancePay).toBe(14000);
    expect(result.netSalaryPayable).toBe(12500);
  });

  it("computes reading sales deducting testingQty", () => {
    expect(
      computeReadingSales({
        openingMeter: 1000,
        closingMeter: 1205,
        testingQty: 5,
        rate: 95,
      }),
    ).toEqual({ qty: 200, amount: 19000 });

    expect(
      computeReadingSales({
        openingMeter: 1000,
        closingMeter: null,
        testingQty: 0,
        rate: 95,
      }),
    ).toEqual({ qty: 0, amount: 0 });
  });

  it("computes month date range in UTC", () => {
    const { start, end } = computeMonthDateRange("2026-12");
    expect(start.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(end.toISOString().slice(0, 10)).toBe("2026-12-31");
  });

  it("always returns all 5 required document types", () => {
    const mapped = mapEmployeeDocuments([
      {
        id: "d1",
        docType: "Aadhaar Card",
        status: "VERIFIED",
        verified: true,
        fileName: "aadhaar.pdf",
        fileType: "application/pdf",
        fileSize: 12345,
        fileUrl: "https://example.com/aadhaar.pdf",
        uploadedAt: new Date("2026-12-01T10:00:00.000Z"),
      },
    ]);
    expect(mapped).toHaveLength(5);
    const aadhaar = mapped.find((d) => d.docType === "Aadhaar Card");
    expect(aadhaar?.status).toBe("verified");
    const police = mapped.find((d) => d.docType === "Police Verification");
    expect(police?.status).toBe("missing");
    expect(police?.id).toBeNull();
  });
});

