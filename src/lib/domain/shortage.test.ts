import { describe, expect, it } from "vitest";
import {
  buildShortageRegister,
  daysInMonth,
  shortageRegisterCsv,
  shortageTotal,
  uniformTotals,
} from "@/lib/domain/shortage";
import type { Employee, ShortageEntry } from "@/data/types";

const emp = (id: string, status: Employee["status"] = "active") =>
  ({ id, empId: id.toUpperCase(), name: `Name ${id}`, status }) as Employee;

const entries: ShortageEntry[] = [
  { id: "1", employeeId: "a", date: "2026-12-03", amount: 100, source: "manual", note: "" },
  { id: "2", employeeId: "a", date: "2026-12-03", amount: 50, source: "manual", note: "" },
  { id: "3", employeeId: "b", date: "2026-12-31", amount: 20, source: "manual", note: "" },
  { id: "4", employeeId: "a", date: "2026-11-30", amount: 999, source: "manual", note: "" },
  { id: "5", employeeId: "c", date: "2026-12-10", amount: 70, source: "manual", note: "" },
];

describe("shortage register", () => {
  it("knows month lengths", () => {
    expect(daysInMonth("2026-12")).toBe(31);
    expect(daysInMonth("2028-02")).toBe(29);
  });

  it("sums same-day entries and keeps other months out", () => {
    const reg = buildShortageRegister(entries, [emp("a"), emp("b")], "2026-12");
    expect(reg.rows[0]!.cells[2]).toBe(150);
    expect(reg.rows[0]!.total).toBe(150);
    expect(reg.rows[1]!.cells[30]).toBe(20);
    expect(reg.grand).toBe(170);
  });

  it("hides inactive staff unless they have an entry that month", () => {
    const reg = buildShortageRegister(
      entries,
      [emp("a"), emp("c", "inactive"), emp("d", "inactive")],
      "2026-12",
    );
    expect(reg.rows.map((r) => r.employee.id)).toEqual(["a", "c"]);
  });

  it("totals per employee and month", () => {
    expect(shortageTotal(entries, "a", "2026-12")).toBe(150);
    expect(shortageTotal(entries, "a")).toBe(1149);
  });

  it("exports a CSV with day columns and totals", () => {
    const csv = shortageRegisterCsv(buildShortageRegister(entries, [emp("a")], "2026-12"));
    const lines = csv.split("\n");
    expect(lines[0]!.split(",")).toHaveLength(31 + 3);
    expect(lines[1]!.endsWith(",150")).toBe(true);
  });

  it("splits uniform paid and deducted", () => {
    expect(
      uniformTotals([
        { id: "1", date: "", item: "Shirt", qty: 2, amount: 600, mode: "paid", note: "" },
        { id: "2", date: "", item: "Cap", qty: 1, amount: 150, mode: "deducted", note: "" },
      ]),
    ).toEqual({ paid: 600, deducted: 150, total: 750, count: 2 });
  });
});
