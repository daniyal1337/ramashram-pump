// Derived business numbers computed from the store. Pure functions: pass state in.
import type { AppData } from "@/store/app-store";
import type {
  CashDenominations,
  CreditCustomer,
  FuelType,
  Nozzle,
  ShiftId,
  Side,
  TankId,
} from "@/data/types";
import { TODAY } from "@/data/mock";
import {
  caBalance,
  closingBookStock,
  creditBalance,
  daysOfStock,
  fillPercent,
  grossSale,
  mergeDenominations,
  netSale,
  saleValue,
  stockVariation,
  tankAvailable,
} from "./calc";
import { daysBetween } from "@/lib/format";
import { remainingTesting } from "./station-rules";

export const SHIFT_IDS: ShiftId[] = [1, 2, 3];

export function testingQty(s: AppData, nozzleId: string, shift: ShiftId): number {
  return s.testing
    .filter((t) => t.nozzleId === nozzleId && t.shift === shift)
    .reduce((a, t) => a + t.qty, 0);
}

export function assignmentFor(s: AppData, pump: number, side: Side, shift: ShiftId) {
  return s.assignments.find((a) => a.pump === pump && a.side === side && a.shift === shift);
}

/** Opening meter reading for the currently active CA on a nozzle in a shift (uses latest handover closing if handed over). */
export function effectiveNozzleOpening(s: AppData, nozzleId: string, shift: ShiftId): number {
  const latest = s.handovers.find(
    (h) => h.shift === shift && h.readings.some((r) => r.nozzleId === nozzleId),
  );
  if (latest) {
    const hr = latest.readings.find((r) => r.nozzleId === nozzleId);
    if (hr) return hr.closing;
  }
  return s.readings.find((r) => r.nozzleId === nozzleId && r.shift === shift)?.opening ?? 0;
}
export function employeeName(s: AppData, id: string | undefined | null): string {
  if (!id) return "—";
  return s.employees.find((e) => e.id === id)?.name ?? "—";
}

export interface NozzleRow {
  nozzle: Nozzle;
  shift: ShiftId;
  opening: number;
  closing: number | null;
  confirmed: boolean;
  gross: number;
  testing: number;
  net: number;
  rate: number;
  amount: number;
  caId: string | null;
}

export function nozzleRow(s: AppData, n: Nozzle, shift: ShiftId): NozzleRow {
  const rd = s.readings.find((r) => r.nozzleId === n.id && r.shift === shift);
  const opening = rd?.opening ?? 0;
  const closing = rd?.closing ?? null;
  const testing = testingQty(s, n.id, shift);
  const gross = grossSale(opening, closing);
  const net = closing == null ? 0 : netSale(opening, closing, testing);
  const rate = s.prices[n.fuel];
  return {
    nozzle: n,
    shift,
    opening,
    closing,
    confirmed: rd?.confirmed ?? false,
    gross,
    testing,
    net,
    rate,
    amount: saleValue(net, rate),
    caId: assignmentFor(s, n.pump, n.side, shift)?.caId ?? null,
  };
}

export function shiftRows(s: AppData, shift: ShiftId): NozzleRow[] {
  return s.nozzles.map((n) => nozzleRow(s, n, shift));
}

export function allRowsToday(s: AppData): NozzleRow[] {
  return SHIFT_IDS.flatMap((sh) => shiftRows(s, sh));
}

export interface TankToday {
  opening: number;
  received: number;
  sold: number;
  testing: number;
  book: number;
  available: number;
  percent: number;
  dip: number | null;
  variation: number | null;
  days: number;
}

export function tankToday(s: AppData, tankId: TankId): TankToday {
  const tank = s.tanks.find((t) => t.id === tankId);
  if (!tank) throw new Error(`Tank ${tankId} not found`);
  const received = s.purchases
    .filter((p) => p.date === TODAY && p.tankId === tankId)
    .reduce((a, p) => a + p.qty, 0);
  const rows = allRowsToday(s).filter((r) => r.nozzle.tankId === tankId);
  const sold = rows.reduce((a, r) => a + r.net, 0);
  const testing = rows.reduce((a, r) => a + (r.closing == null ? 0 : r.testing), 0);
  const book = Math.round(closingBookStock(tank.opening, received, sold, testing) * 100) / 100;
  return {
    opening: tank.opening,
    received,
    sold,
    testing,
    book,
    available: tankAvailable(tank.capacity, book),
    percent: fillPercent(tank.capacity, book),
    dip: tank.dip,
    variation: tank.dip == null ? null : Math.round(stockVariation(tank.dip, book) * 100) / 100,
    days: daysOfStock(book, tank.avgDaily),
  };
}

export function totalStock(s: AppData): number {
  return s.tanks.reduce((a, t) => a + tankToday(s, t.id).book, 0);
}

/** One CA's accounting for a shift (or all shifts when shift is omitted). */
export interface CAAccount {
  caId: string;
  rows: NozzleRow[];
  litres: number;
  testing: number;
  sale: number;
  upi: number;
  card: number;
  credit: number;
  deposited: number;
  pendingDeposits: number;
  cash: number; // cash expected from CA = sale − upi − card − credit
  balance: number; // positive = CA still owes
}

export function caAccount(s: AppData, caId: string, shift?: ShiftId): CAAccount {
  const shifts = shift ? [shift] : SHIFT_IDS;
  const rows: NozzleRow[] = [];
  for (const sh of shifts) {
    // 1. Completed handover segments where this CA handed over mid-shift
    for (const h of s.handovers.filter((x) => x.fromCaId === caId && x.shift === sh)) {
      for (const hr of h.readings) {
        const nozzle = s.nozzles.find((n) => n.id === hr.nozzleId);
        if (!nozzle) continue;
        rows.push({
          nozzle,
          shift: sh,
          opening: hr.opening,
          closing: hr.closing,
          confirmed: true,
          gross: hr.closing - hr.opening,
          testing: hr.testing ?? 0,
          net: hr.litres,
          rate: hr.rate,
          amount: hr.amount,
          caId,
        });
      }
    }
    // 2. Active assignment segments (from effective opening after any prior handover to shift closing)
    for (const a of s.assignments.filter((x) => x.caId === caId && x.shift === sh)) {
      for (const n of s.nozzles.filter((x) => x.pump === a.pump && x.side === a.side)) {
        const base = nozzleRow(s, n, sh);
        const effOpen = effectiveNozzleOpening(s, n.id, sh);
        if (effOpen === base.opening) {
          rows.push(base);
        } else {
          const gross = grossSale(effOpen, base.closing);
          const testing = remainingTesting(s, caId, n.id, sh);
          const net = base.closing == null ? 0 : netSale(effOpen, base.closing, testing);
          rows.push({
            ...base,
            opening: effOpen,
            gross,
            testing,
            net,
            amount: saleValue(net, base.rate),
          });
        }
      }
    }
  }
  const sale = rows.reduce((a, r) => a + r.amount, 0);
  const cols = s.collections.filter((c) => c.caId === caId && shifts.includes(c.shift));
  const upi = cols.reduce((a, c) => a + c.upi, 0);
  const card = cols.reduce((a, c) => a + c.card, 0);
  const credit = s.creditTxns
    .filter(
      (t) =>
        t.date === TODAY &&
        t.kind === "purchase" &&
        t.caId === caId &&
        t.shift != null &&
        shifts.includes(t.shift),
    )
    .reduce((a, t) => a + t.amount, 0);
  const deps = s.deposits.filter((d) => d.caId === caId && shifts.includes(d.shift));
  const deposited = deps.filter((d) => d.status === "confirmed").reduce((a, d) => a + d.amount, 0);
  const pendingDeposits = deps
    .filter((d) => d.status === "pending")
    .reduce((a, d) => a + d.amount, 0);
  return {
    caId,
    rows,
    litres: rows.reduce((a, r) => a + r.net, 0),
    testing: rows.reduce((a, r) => a + (r.closing == null ? 0 : r.testing), 0),
    sale,
    upi,
    card,
    credit,
    deposited,
    pendingDeposits,
    cash: Math.round((sale - upi - card - credit) * 100) / 100,
    balance: caBalance(sale, { cashDeposited: deposited, upi, card, credit }),
  };
}

export function casInShift(s: AppData, shift: ShiftId): string[] {
  return [
    ...new Set([
      ...s.assignments.filter((a) => a.shift === shift).map((a) => a.caId),
      ...s.handovers.filter((h) => h.shift === shift).map((h) => h.fromCaId),
    ]),
  ];
}

export function casToday(s: AppData): string[] {
  return [...new Set([...s.assignments.map((a) => a.caId), ...s.handovers.map((h) => h.fromCaId)])];
}

export interface DayTotals {
  litres: Record<FuelType, number>;
  totalLitres: number;
  amount: number;
  upi: number;
  card: number;
  credit: number;
  cash: number;
  testing: number;
  byShift: [number, number, number];
}

export function dayTotals(s: AppData, shiftFilter?: ShiftId): DayTotals {
  const rows = shiftFilter ? shiftRows(s, shiftFilter) : allRowsToday(s);
  const litres: Record<FuelType, number> = { MS: 0, XP95: 0, HSD: 0 };
  for (const r of rows) litres[r.nozzle.fuel] += r.net;
  const amount = rows.reduce((a, r) => a + r.amount, 0);
  const cols = s.collections.filter((c) => !shiftFilter || c.shift === shiftFilter);
  const upi = cols.reduce((a, c) => a + c.upi, 0);
  const card = cols.reduce((a, c) => a + c.card, 0);
  const credit = s.creditTxns
    .filter(
      (t) => t.date === TODAY && t.kind === "purchase" && (!shiftFilter || t.shift === shiftFilter),
    )
    .reduce((a, t) => a + t.amount, 0);
  const byShift = SHIFT_IDS.map((sh) => shiftRows(s, sh).reduce((a, r) => a + r.amount, 0)) as [
    number,
    number,
    number,
  ];
  return {
    litres,
    totalLitres: litres.MS + litres.XP95 + litres.HSD,
    amount,
    upi,
    card,
    credit,
    cash: Math.max(0, amount - upi - card - credit),
    testing: rows.reduce((a, r) => a + (r.closing == null ? 0 : r.testing), 0),
    byShift,
  };
}

// ---- Credit ----
export function customerBalance(s: AppData, id: string): number {
  const c = s.customers.find((x) => x.id === id);
  if (!c) return 0;
  const txns = s.creditTxns.filter((t) => t.customerId === id);
  const purchase = txns.filter((t) => t.kind === "purchase").reduce((a, t) => a + t.amount, 0);
  const paid = txns.filter((t) => t.kind === "payment").reduce((a, t) => a + t.amount, 0);
  return creditBalance(c.openingBalance, purchase, paid);
}

export type CreditStatus = "Paid" | "Pending" | "Overdue" | "Limit exceeded";

export function customerStatus(s: AppData, c: CreditCustomer): CreditStatus {
  const bal = customerBalance(s, c.id);
  if (bal <= 0) return "Paid";
  if (bal > c.limit) return "Limit exceeded";
  const payments = s.creditTxns
    .filter((t) => t.customerId === c.id && t.kind === "payment")
    .map((t) => t.date)
    .sort();
  const last = payments.at(-1);
  if (!last || daysBetween(last, TODAY) > 30) return "Overdue";
  return "Pending";
}

export function lastTxnDate(s: AppData, id: string): string | null {
  const d = s.creditTxns
    .filter((t) => t.customerId === id)
    .map((t) => t.date)
    .sort();
  return d.at(-1) ?? null;
}

export function totalOutstanding(s: AppData): number {
  return s.customers.reduce((a, c) => a + Math.max(0, customerBalance(s, c.id)), 0);
}

// ---- Cash drawer ----
export interface DrawerSummary {
  opening: number;
  caCash: number;
  added: number;
  withdrawn: number;
  bank: number;
  expenses: number;
  transfer: number;
  expected: number;
  physical: number | null;
  diff: number | null;
}

export function drawerSummary(s: AppData): DrawerSummary {
  const sum = (type: string) =>
    s.drawer.filter((d) => d.type === type).reduce((a, d) => a + d.amount, 0);
  const opening = sum("opening");
  const caCash =
    s.deposits
      .filter((d) => d.status === "confirmed" && d.type !== "Bank Transfer")
      .reduce((a, d) => a + d.amount, 0) + sum("ca-cash");
  const added = sum("add");
  const withdrawn = sum("withdraw");
  const bank = sum("bank-deposit");
  const transfer = sum("transfer");
  const expenses =
    s.expenses
      .filter((e) => e.date === TODAY && e.method === "Cash")
      .reduce((a, e) => a + e.amount, 0) + sum("expense");
  const expected = opening + caCash + added - withdrawn - bank - expenses - transfer;
  return {
    opening,
    caCash,
    added,
    withdrawn,
    bank,
    expenses,
    transfer,
    expected,
    physical: s.physicalCash,
    diff: s.physicalCash == null ? null : s.physicalCash - expected,
  };
}

/** Net note & coin breakdown currently expected in the cash drawer. */
export function drawerDenominations(s: AppData): CashDenominations {
  let counts: CashDenominations = {};
  for (const d of s.drawer) {
    const sign: 1 | -1 = ["opening", "ca-cash", "add"].includes(d.type) ? 1 : -1;
    counts = mergeDenominations(counts, d.denominations, sign);
  }
  for (const dep of s.deposits) {
    if (dep.status === "confirmed" && dep.type !== "Bank Transfer") {
      counts = mergeDenominations(counts, dep.denominations, 1);
    }
  }
  for (const exp of s.expenses) {
    if (exp.date === TODAY && exp.method === "Cash") {
      counts = mergeDenominations(counts, exp.denominations, -1);
    }
  }
  return counts;
}
export function todayExpenses(s: AppData): number {
  return s.expenses.filter((e) => e.date === TODAY).reduce((a, e) => a + e.amount, 0);
}

// ---- Pumps ----
export type PumpState = "Maintenance" | "Closing pending" | "Active" | "CA assigned" | "Available";

export function pumpState(s: AppData, pumpId: number, shift: ShiftId): PumpState {
  const p = s.pumps.find((x) => x.id === pumpId);
  if (p?.status === "maintenance") return "Maintenance";
  const rows = s.nozzles.filter((n) => n.pump === pumpId).map((n) => nozzleRow(s, n, shift));
  if (rows.some((r) => r.closing != null && !r.confirmed) && rows.every((r) => r.closing != null))
    return "Closing pending";
  const f = assignmentFor(s, pumpId, "front", shift);
  const b = assignmentFor(s, pumpId, "back", shift);
  if (f && b) return "Active";
  if (f || b) return "CA assigned";
  return "Available";
}

export function pumpSaleToday(s: AppData, pumpId: number): { litres: number; amount: number } {
  const rows = allRowsToday(s).filter((r) => r.nozzle.pump === pumpId);
  return {
    litres: rows.reduce((a, r) => a + r.net, 0),
    amount: rows.reduce((a, r) => a + r.amount, 0),
  };
}

export function pumpFuels(s: AppData, pumpId: number): FuelType[] {
  return [...new Set(s.nozzles.filter((n) => n.pump === pumpId).map((n) => n.fuel))];
}

// ---- Alerts / notifications ----
export interface Alert {
  id: string;
  level: "danger" | "warning" | "info";
  title: string;
  detail: string;
  to: string;
}

export function alerts(s: AppData): Alert[] {
  const out: Alert[] = [];
  for (const t of s.tanks) {
    const tt = tankToday(s, t.id);
    if (tt.book <= t.threshold)
      out.push({
        id: `tank-${t.id}`,
        level: "danger",
        title: `${t.name} running low`,
        detail: `${Math.round(tt.book).toLocaleString("en-IN")} L left · about ${tt.days.toFixed(1)} days`,
        to: `/stock/${t.id}`,
      });
  }
  const pend = s.deposits.filter((d) => d.status === "pending");
  if (pend.length)
    out.push({
      id: `dep-${pend.length}`,
      level: "warning",
      title: `${pend.length} CA cash deposit${pend.length > 1 ? "s" : ""} awaiting confirmation`,
      detail: pend.map((d) => employeeName(s, d.caId)).join(", "),
      to: "/cash",
    });
  const sh = s.currentShift;
  const open = shiftRows(s, sh).filter(
    (r) => s.pumps.find((p) => p.id === r.nozzle.pump)?.status === "active" && !r.confirmed,
  );
  if (open.length)
    out.push({
      id: `shift-${sh}`,
      level: "warning",
      title: `Shift ${sh} closing pending`,
      detail: `${open.length} meters not yet confirmed`,
      to: "/sales",
    });
  for (const c of s.customers) {
    const st = customerStatus(s, c);
    if (st === "Limit exceeded" || st === "Overdue")
      out.push({
        id: `cr-${c.id}-${st}`,
        level: st === "Limit exceeded" ? "danger" : "warning",
        title: `${c.name}: ${st === "Overdue" ? "payment overdue" : "credit limit exceeded"}`,
        detail: `Outstanding ₹${Math.round(customerBalance(s, c.id)).toLocaleString("en-IN")}`,
        to: `/credit/${c.id}`,
      });
  }
  for (const r of s.reminders.filter(
    (x) => !x.done && daysBetween(TODAY, x.date) <= 8 && daysBetween(TODAY, x.date) >= 0,
  )) {
    if (["Salary payment", "Fuel tanker arrival", "Equipment maintenance"].includes(r.category))
      out.push({
        id: `rem-${r.id}`,
        level: "info",
        title: r.title,
        detail: `${r.category} · ${r.date === TODAY ? "today" : `in ${daysBetween(TODAY, r.date)} days`}`,
        to: "/reminders",
      });
  }
  for (const p of s.pumps.filter((x) => x.status === "maintenance"))
    out.push({
      id: `pump-${p.id}`,
      level: "info",
      title: `Pump ${p.id} under maintenance`,
      detail: p.machineId,
      to: `/pumps/${p.id}`,
    });
  return out;
}
