import type { DigitalChannel, DigitalPayment } from "@/data/types";
import { addDays } from "@/lib/format";

export const CHANNELS: DigitalChannel[] = ["paytm", "xtraPower", "pinelabs", "misc"];

export const CHANNEL_LABEL: Record<DigitalChannel, string> = {
  paytm: "Paytm",
  xtraPower: "Xtra Power",
  pinelabs: "ICICI Pinelabs",
  misc: "Miscellaneous",
};

export type Period = "daily" | "weekly" | "monthly";

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Weekday of a YYYY-MM-DD date, 0 = Monday. */
function mondayIndex(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return (new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1)).getUTCDay() + 6) % 7;
}

/** The date range a period covers around an anchor date. Weeks run Monday to Sunday. */
export function periodRange(period: Period, anchor: string): { from: string; to: string } {
  if (period === "daily") return { from: anchor, to: anchor };
  if (period === "weekly") {
    const from = addDays(anchor, -mondayIndex(anchor));
    return { from, to: addDays(from, 6) };
  }
  const month = anchor.slice(0, 7);
  const from = `${month}-01`;
  const next = addDays(`${month}-28`, 4).slice(0, 7);
  return { from, to: addDays(`${next}-01`, -1) };
}

/** Moves the anchor one period back (-1) or forward (+1). */
export function shiftAnchor(period: Period, anchor: string, dir: -1 | 1): string {
  if (period === "daily") return addDays(anchor, dir);
  if (period === "weekly") return addDays(anchor, dir * 7);
  const [y, m] = anchor.split("-").map(Number);
  const d = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + dir, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-01`;
}

export type ChannelTotals = Record<DigitalChannel, number> & { total: number };

function emptyTotals(): ChannelTotals {
  return { paytm: 0, xtraPower: 0, pinelabs: 0, misc: 0, total: 0 };
}

function add(t: ChannelTotals, p: DigitalPayment) {
  t[p.channel] = r2(t[p.channel] + p.amount);
  t.total = r2(t.total + p.amount);
}

/** Totals for a date range: overall, per day (every day listed, oldest first) and per shift. */
export function summarizeDigital(payments: DigitalPayment[], from: string, to: string) {
  const inRange = payments.filter((p) => p.date >= from && p.date <= to);
  const totals = emptyTotals();
  const byDay = new Map<string, ChannelTotals>();
  for (let d = from; d <= to; d = addDays(d, 1)) byDay.set(d, emptyTotals());
  const byShift = new Map<number, ChannelTotals>([
    [1, emptyTotals()],
    [2, emptyTotals()],
    [3, emptyTotals()],
  ]);
  for (const p of inRange) {
    add(totals, p);
    const day = byDay.get(p.date);
    if (day) add(day, p);
    if (p.shift) add(byShift.get(p.shift)!, p);
  }
  return {
    payments: inRange.sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)),
    totals,
    days: [...byDay.entries()].map(([date, t]) => ({ date, ...t })),
    shifts: [...byShift.entries()].map(([shift, t]) => ({ shift, ...t })),
  };
}

export function digitalCsv(days: Array<{ date: string } & ChannelTotals>): string {
  const head = ["Date", ...CHANNELS.map((c) => CHANNEL_LABEL[c]), "Total"];
  const rows = days.map((d) => [d.date, ...CHANNELS.map((c) => d[c]), d.total]);
  const sum = (k: DigitalChannel | "total") => r2(days.reduce((a, d) => a + d[k], 0));
  const foot = ["Total", ...CHANNELS.map(sum), sum("total")];
  return [head, ...rows, foot].map((r) => r.join(",")).join("\n");
}
