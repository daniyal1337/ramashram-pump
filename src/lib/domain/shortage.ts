import type { Employee, ShortageEntry, UniformRecord } from "@/data/types";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Days in a "YYYY-MM" month. */
export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y ?? 2026, m ?? 1, 0)).getUTCDate();
}

export function shortageTotal(entries: ShortageEntry[], employeeId: string, month?: string) {
  return r2(
    entries
      .filter((e) => e.employeeId === employeeId && (!month || e.date.startsWith(month)))
      .reduce((a, e) => a + e.amount, 0),
  );
}

export function uniformTotals(uniforms: UniformRecord[] = []) {
  const paid = r2(uniforms.filter((u) => u.mode === "paid").reduce((a, u) => a + u.amount, 0));
  const deducted = r2(
    uniforms.filter((u) => u.mode === "deducted").reduce((a, u) => a + u.amount, 0),
  );
  return { paid, deducted, total: r2(paid + deducted), count: uniforms.length };
}

export interface RegisterRow {
  employee: Employee;
  /** Index 0 = day 1. Several entries on one day are added together. */
  cells: number[];
  total: number;
}

/**
 * Month register like the paper book: one row per employee, one column per day.
 * Lists everyone who is not inactive, plus anyone inactive who has an entry that month.
 */
export function buildShortageRegister(
  entries: ShortageEntry[],
  employees: Employee[],
  month: string,
) {
  const days = daysInMonth(month);
  const inMonth = entries.filter((e) => e.date.startsWith(month));
  const withEntries = new Set(inMonth.map((e) => e.employeeId));
  const rows: RegisterRow[] = employees
    .filter((e) => e.status !== "inactive" || withEntries.has(e.id))
    .map((employee) => {
      const cells = Array<number>(days).fill(0);
      for (const e of inMonth) {
        if (e.employeeId !== employee.id) continue;
        const d = Number(e.date.slice(8, 10));
        if (d >= 1 && d <= days) cells[d - 1] = r2(cells[d - 1]! + e.amount);
      }
      return { employee, cells, total: r2(cells.reduce((a, v) => a + v, 0)) };
    });
  const dayTotals = Array.from({ length: days }, (_, i) =>
    r2(rows.reduce((a, row) => a + row.cells[i]!, 0)),
  );
  return { days, rows, dayTotals, grand: r2(dayTotals.reduce((a, v) => a + v, 0)) };
}

export function shortageRegisterCsv(reg: ReturnType<typeof buildShortageRegister>): string {
  const esc = (v: string | number) => {
    const t = String(v);
    return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
  };
  const head = ["Name", "Emp ID", ...Array.from({ length: reg.days }, (_, i) => i + 1), "Total"];
  const body = reg.rows.map((r) => [
    r.employee.name,
    r.employee.empId,
    ...r.cells.map((v) => (v ? v : "")),
    r.total,
  ]);
  const foot = ["Day total", "", ...reg.dayTotals.map((v) => (v ? v : "")), reg.grand];
  return [head, ...body, foot].map((row) => row.map(esc).join(",")).join("\n");
}
