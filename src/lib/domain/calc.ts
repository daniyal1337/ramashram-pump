// Core petrol pump business formulas. Keep pure: they are unit-tested.
import type { CashDenominations, DenominationKey } from "@/data/types";

export const DENOMINATIONS: readonly DenominationKey[] = [
  500, 200, 100, 50, 20, 10, 5, 2, 1,
] as const;

/** Closing Book Stock = Opening + Received − Sold − Testing */
export function closingBookStock(
  opening: number,
  received: number,
  sold: number,
  testing: number,
): number {
  return opening + received - sold - testing;
}

/** Physical dip − book stock. Negative = shortage, positive = excess. */
export function stockVariation(physical: number, book: number): number {
  return physical - book;
}

/** Gross Sale Litres = Closing Meter − Opening Meter */
export function grossSale(opening: number, closing: number | null | undefined): number {
  if (closing == null || closing < opening) return 0;
  return closing - opening;
}

/** Net Sale Litres = Gross − Testing */
export function netSale(
  opening: number,
  closing: number | null | undefined,
  testing: number,
): number {
  return Math.max(0, grossSale(opening, closing) - testing);
}

export function saleValue(netLitres: number, rate: number): number {
  return Math.round(netLitres * rate * 100) / 100;
}

/** CA balance pending = sale value − (cash deposited + UPI + card + credit). Positive = CA owes. */
export function caBalance(
  saleAmount: number,
  c: { cashDeposited: number; upi: number; card: number; credit: number },
): number {
  return Math.round((saleAmount - c.cashDeposited - c.upi - c.card - c.credit) * 100) / 100;
}

export function tankAvailable(capacity: number, stock: number): number {
  return Math.max(0, capacity - stock);
}

export function fillPercent(capacity: number, stock: number): number {
  if (capacity <= 0) return 0;
  return Math.min(100, Math.max(0, (stock / capacity) * 100));
}

/** Whether a tanker delivery fits the tank. */
export function deliveryFits(capacity: number, stock: number, quantity: number): boolean {
  return stock + quantity <= capacity;
}

export function daysOfStock(stock: number, avgDaily: number): number {
  if (avgDaily <= 0) return Infinity;
  return stock / avgDaily;
}

export type RefillPriority = "Critical" | "High" | "Medium" | "Low";

export function refillPriority(stock: number, threshold: number, days: number): RefillPriority {
  if (stock <= threshold * 0.6 || days < 1.5) return "Critical";
  if (stock <= threshold || days < 3) return "High";
  if (days < 5) return "Medium";
  return "Low";
}

/** Whole litres needed to bring a tank back up to its minimum stock; 0 when already there. */
export function minStockRefill(minStock: number, stock: number): number {
  return Math.max(0, Math.ceil(minStock - stock));
}

/** Recommend filling in whole 4,000 L tanker compartments, never beyond 95% of capacity. */
export function recommendedRefill(capacity: number, stock: number): number {
  const room = capacity * 0.95 - stock;
  if (room <= 0) return 0;
  return Math.floor(room / 4000) * 4000;
}

/** Credit balance = previous + purchase − deposit (matches the register's credit details). */
export function creditBalance(previous: number, purchase: number, deposit: number): number {
  return previous + purchase - deposit;
}

/** Salary net = gross pro-rated by attendance + incentives + bonus − advance − deductions. */
export function netSalary(s: {
  monthly: number;
  daysInMonth: number;
  daysPresent: number;
  incentives: number;
  bonus: number;
  advance: number;
  deductions: number;
}): number {
  const base = (s.monthly / s.daysInMonth) * s.daysPresent;
  return Math.round(base + s.incentives + s.bonus - s.advance - s.deductions);
}

/** Calculate litres and ₹ value for a single nozzle during a CA handover. */
export function handoverNozzleCalc(
  opening: number,
  closing: number,
  rate: number,
  testing = 0,
): { litres: number; amount: number } {
  const litres = Math.round(netSale(opening, closing, testing) * 100) / 100;
  return { litres, amount: saleValue(litres, rate) };
}

/** Sum ₹ value of cash denominations (e.g. { 500: 20, 200: 10 } => 12000). */
export function denominationTotal(d?: CashDenominations | null): number {
  if (!d) return 0;
  let total = 0;
  for (const k of DENOMINATIONS) {
    const qty = d[k] ?? 0;
    if (Number.isFinite(qty) && qty > 0) total += k * Math.floor(qty);
  }
  return total;
}

/** Total number of notes & coins in a denomination map. */
export function denominationNoteCount(d?: CashDenominations | null): number {
  if (!d) return 0;
  let count = 0;
  for (const k of DENOMINATIONS) {
    const qty = d[k] ?? 0;
    if (Number.isFinite(qty) && qty > 0) count += Math.floor(qty);
  }
  return count;
}

/** Add or subtract denomination counts (sign = 1 or -1). */
export function mergeDenominations(
  base: CashDenominations,
  delta?: CashDenominations | null,
  sign: 1 | -1 = 1,
): CashDenominations {
  const out: CashDenominations = { ...base };
  if (!delta) return out;
  for (const k of DENOMINATIONS) {
    const next = (out[k] ?? 0) + sign * (delta[k] ?? 0);
    if (next !== 0) out[k] = next;
    else delete out[k];
  }
  return out;
}

/** Produce a realistic Indian note/coin mix that sums exactly to Math.round(amount). */
export function breakdownAmount(amount: number): CashDenominations {
  let rem = Math.max(0, Math.round(amount));
  const out: CashDenominations = {};
  if (rem === 0) return out;
  const ratios: Array<[DenominationKey, number]> = [
    [500, 0.62],
    [200, 0.5],
    [100, 0.55],
    [50, 0.5],
    [20, 0.5],
  ];
  for (const [k, ratio] of ratios) {
    const n = Math.floor((rem * ratio) / k);
    if (n > 0) {
      out[k] = (out[k] ?? 0) + n;
      rem -= n * k;
    }
  }
  for (const k of DENOMINATIONS) {
    const n = Math.floor(rem / k);
    if (n > 0) {
      out[k] = (out[k] ?? 0) + n;
      rem -= n * k;
    }
  }
  return out;
}
