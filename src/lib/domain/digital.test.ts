import { describe, expect, it } from "vitest";
import { digitalCsv, periodRange, shiftAnchor, summarizeDigital } from "@/lib/domain/digital";
import type { DigitalPayment } from "@/data/types";

const p = (date: string, channel: DigitalPayment["channel"], amount: number, shift?: 1 | 2 | 3) =>
  ({
    id: `${date}${channel}${amount}`,
    date,
    time: "10:00",
    channel,
    amount,
    shift,
    reference: "",
    note: "",
  }) as DigitalPayment;

describe("digital payments", () => {
  it("builds Monday–Sunday weeks and whole months", () => {
    // 2026-12-21 is a Monday, 2026-12-24 a Thursday
    expect(periodRange("weekly", "2026-12-24")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(periodRange("weekly", "2026-12-27")).toEqual({ from: "2026-12-21", to: "2026-12-27" });
    expect(periodRange("monthly", "2026-02-14")).toEqual({ from: "2026-02-01", to: "2026-02-28" });
    expect(periodRange("daily", "2026-12-05")).toEqual({ from: "2026-12-05", to: "2026-12-05" });
  });

  it("steps periods", () => {
    expect(shiftAnchor("monthly", "2026-01-31", -1)).toBe("2025-12-01");
    expect(shiftAnchor("weekly", "2026-12-24", 1)).toBe("2026-12-31");
  });

  it("totals by channel, day and shift within the range only", () => {
    const s = summarizeDigital(
      [
        p("2026-12-01", "paytm", 100, 1),
        p("2026-12-01", "pinelabs", 50, 2),
        p("2026-12-03", "misc", 25),
        p("2026-12-04", "paytm", 999),
      ],
      "2026-12-01",
      "2026-12-03",
    );
    expect(s.totals).toEqual({ paytm: 100, xtraPower: 0, pinelabs: 50, misc: 25, total: 175 });
    expect(s.days).toHaveLength(3);
    expect(s.days[1]!.total).toBe(0);
    expect(s.shifts[0]!.paytm).toBe(100);
    expect(s.shifts[1]!.pinelabs).toBe(50);
    expect(s.payments).toHaveLength(3);
  });

  it("exports CSV with a total row", () => {
    const s = summarizeDigital([p("2026-12-01", "paytm", 100)], "2026-12-01", "2026-12-02");
    const lines = digitalCsv(s.days).split("\n");
    expect(lines[0]).toBe("Date,Paytm,Xtra Power,ICICI Pinelabs,Miscellaneous,Total");
    expect(lines.at(-1)).toBe("Total,100,0,0,0,100");
  });
});
