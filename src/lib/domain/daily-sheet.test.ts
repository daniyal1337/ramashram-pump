import { describe, expect, it } from "vitest";
import { buildBlankDailySheet, computeDailySheet, splitRsPaise } from "./daily-sheet";
import { isAllowedDocFile } from "@/features/employees/EmployeeDocPicker";

describe("Daily Sheet calculations (Ramashram register format)", () => {
  it("reproduces exact Ramashram daily sheet totals and Bal. Next S.M", () => {
    const s = buildBlankDailySheet("2026-11-28", "Raghav");
    s.rates = { ms: 102.12, xp95: 109.24, hsd: 95.2, cng: 86.98 };
    // Set opening/closing so MS gross = 10732.12, testing = 80 -> net = 10652.12
    s.ms[0] = { label: "MS-1", opening: 0, closing: 10732.12 };
    s.testing.ms = 80;
    // XP95 gross = 2501.35, testing = 20 -> net = 2481.35
    s.xp95[0] = { label: "XP95-1", opening: 0, closing: 2501.35 };
    s.testing.xp95 = 20;
    // HSD gross = 4230.83, testing = 70 -> net = 4160.83
    s.hsd[0] = { label: "HSD-1", opening: 0, closing: 4230.83 };
    s.testing.hsd = 70;
    // CNG gross = 8406.04, testing = 0 -> net = 8406.04
    s.cng[0] = { label: "CNG-1", opening: 0, closing: 8406.04 };
    // Lubes: CNG 1 Ltr (idx 3) 176 -> 174 @ 310 = 620; Adon 5 ML (idx 12) 2182 -> 2173 @ 10 = 90 -> total 710
    s.lubesRight[3] = { ...s.lubesRight[3]!, opening: 176, closing: 174 };
    s.lubesRight[12] = { ...s.lubesRight[12]!, opening: 2182, closing: 2173 };

    s.particulars.puc = 3200;
    s.particulars.lastBalance = 640.99;
    s.particulars.customerDeposit = 4760;
    s.particulars.creditSales = 2211;
    s.digital.paytm = 1184671;
    s.particulars.linkDigitalToCard = true;
    s.particulars.expenses = 433265;
    s.particulars.cashDeposit = 875000;

    const c = computeDailySheet(s);
    expect(c.msNet).toBe(10652.12);
    expect(c.xp95Net).toBe(2481.35);
    expect(c.hsdNet).toBe(4160.83);
    expect(c.cngNet).toBe(8406.04);
    expect(c.lubesTotal).toBe(710);
    expect(c.msAmount).toBe(1087794.49);
    expect(c.xp95Amount).toBe(271062.67);
    expect(c.hsdAmount).toBe(396111.02);
    expect(c.cngAmount).toBe(731157.36);
    expect(c.grossTotal).toBe(2495436.53);
    expect(c.creditCardAmount).toBe(1184671);
    expect(c.balNextSm).toBe(289.53);
    expect(splitRsPaise(c.balNextSm)).toEqual({ rs: "289", p: "53" });
  });
});

describe("Employee document file validation", () => {
  it("accepts PDF and image files and rejects other file types", () => {
    expect(isAllowedDocFile({ name: "aadhaar.pdf", type: "application/pdf" })).toBe(true);
    expect(isAllowedDocFile({ name: "photo.jpg", type: "image/jpeg" })).toBe(true);
    expect(isAllowedDocFile({ name: "proof.png", type: "image/png" })).toBe(true);
    expect(
      isAllowedDocFile({
        name: "sheet.xlsx",
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    ).toBe(false);
    expect(isAllowedDocFile({ name: "script.exe", type: "application/octet-stream" })).toBe(false);
  });
});
