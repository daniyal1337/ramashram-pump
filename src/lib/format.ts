// Indian formatting helpers: ₹ with lakh/crore grouping, litres, Indian dates.
const inr0 = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 0 });
const inr2 = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function formatINR(value: number, opts: { decimals?: boolean } = {}): string {
  const unit = opts.decimals ? 100 : 1;
  const abs = Math.round(Math.abs(value) * unit) / unit;
  const sign = value < 0 && abs > 0 ? "-" : "";
  return `${sign}₹${(opts.decimals ? inr2 : inr0).format(abs)}`;
}

/** Compact rupees: ₹1.24 L, ₹2.1 Cr. The space never breaks, so chart labels stay on one line. */
export function formatINRCompact(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  if (abs >= 1e7) return `${sign}₹${(abs / 1e7).toFixed(2)}\u00a0Cr`;
  if (abs >= 1e5) return `${sign}₹${(abs / 1e5).toFixed(2)}\u00a0L`;
  if (abs >= 1e3) return `${sign}₹${(abs / 1e3).toFixed(1)}\u00a0K`;
  return `${sign}₹${Math.round(abs)}`;
}

export function formatNum(value: number, decimals = 0): string {
  return new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatL(value: number, decimals = 0): string {
  return `${formatNum(value, decimals)} L`;
}

export function formatMeter(value: number): string {
  return formatNum(value, 2);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function toDate(d: string | Date): Date {
  return typeof d === "string" ? new Date(d.length === 10 ? `${d}T00:00:00` : d) : d;
}

/** 23 Nov 2026 */
export function formatDate(d: string | Date): string {
  const x = toDate(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
}

export function formatDayMonth(d: string | Date): string {
  const x = toDate(d);
  return `${x.getDate()} ${MONTHS[x.getMonth()]}`;
}

export function formatWeekday(d: string | Date): string {
  return DAYS[toDate(d).getDay()] ?? "";
}

export function formatTime(d: string | Date): string {
  const x = toDate(d);
  const h = x.getHours();
  const m = String(x.getMinutes()).padStart(2, "0");
  return `${((h + 11) % 12) + 1}:${m} ${h < 12 ? "AM" : "PM"}`;
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

/** Current wall-clock time in India (IST), independent of server/browser timezone. */
export function istNow(): { date: string; time: string; iso: string } {
  const d = new Date(Date.now() + 330 * 60000);
  const date = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
  const time = `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
  return { date, time, iso: `${date}T${time}` };
}

/** Add days to a YYYY-MM-DD string. */
export function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  const x = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1, d ?? 1) + n * 86400000);
  return `${x.getUTCFullYear()}-${String(x.getUTCMonth() + 1).padStart(2, "0")}-${String(x.getUTCDate()).padStart(2, "0")}`;
}

export function daysBetween(a: string, b: string): number {
  const pa = a.split("-").map(Number);
  const pb = b.split("-").map(Number);
  const ta = Date.UTC(pa[0] ?? 0, (pa[1] ?? 1) - 1, pa[2] ?? 1);
  const tb = Date.UTC(pb[0] ?? 0, (pb[1] ?? 1) - 1, pb[2] ?? 1);
  return Math.round((tb - ta) / 86400000);
}

/** "14:05" -> "2:05 PM" */
export function formatClock(hhmm: string): string {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
