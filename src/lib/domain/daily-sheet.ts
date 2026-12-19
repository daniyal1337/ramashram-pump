import type { AppData } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { dayTotals, drawerSummary, tankToday, todayExpenses } from "@/lib/domain/selectors";
import type { FuelType, TankId } from "@/data/types";

export interface MeterRow {
  label: string;
  opening: number;
  closing: number;
}

export interface LubeRow {
  name: string;
  opening: number | null;
  closing: number | null;
  rate: number;
}

export interface DailySheetData {
  id: string;
  date: string;
  name: string;
  rates: { ms: number; xp95: number; hsd: number; cng: number };
  tanks: {
    tankA: { dip: number; stock: number };
    tankB: { dip: number; stock: number };
    tankD: { dip: number; stock: number };
    xp95: { dip: number; stock: number };
    hsd: { dip: number; stock: number };
  };
  ms: MeterRow[];
  xp95: MeterRow[];
  hsd: MeterRow[];
  cng: MeterRow[];
  testing: { ms: number; xp95: number; hsd: number; cng: number; hsdNote: string };
  bank: { bank1: number; bank2: number; balance: number };
  lubesLeft: LubeRow[];
  lubesRight: LubeRow[];
  particulars: {
    puc: number;
    lastBalance: number;
    customerDeposit: number;
    customerDepositNote: string;
    creditSales: number;
    creditCard: number;
    linkDigitalToCard: boolean;
    expenses: number;
    cashDeposit: number;
  };
  supply: { msA: number; msB: number; msD: number; xp95C: number; hsd: number };
  digital: {
    paytm: number;
    paytmCard: number;
    ags: number;
    pinelabs: number;
    xtraPower: number;
    other: number;
  };
}

export const DEFAULT_LUBES_LEFT: LubeRow[] = [
  { name: "MG Super ½ Ltr", opening: null, closing: null, rate: 158 },
  { name: "MG Super 1 Ltr", opening: null, closing: null, rate: 335 },
  { name: "MG Super 5 Ltr", opening: null, closing: null, rate: 1505 },
  { name: "Pride 1 Ltr", opening: null, closing: null, rate: 355 },
  { name: "Pride 5 Ltr", opening: null, closing: null, rate: 1905 },
  { name: "2 T Supreme 40 ml", opening: null, closing: null, rate: 18 },
  { name: "2 T Supreme 60 ml", opening: null, closing: null, rate: 23 },
  { name: "2 T Supreme ½ Ltr", opening: null, closing: null, rate: 173 },
  { name: "2 T Supreme 1 Ltr", opening: null, closing: null, rate: 282 },
  { name: "Gear Oil 1 Ltr", opening: null, closing: null, rate: 329 },
  { name: "Gear Oil 5 Ltr", opening: null, closing: null, rate: 1745 },
  { name: "Servo 4T 1 Ltr", opening: null, closing: null, rate: 350 },
  { name: "Servo Zoom 4T 900 ml", opening: null, closing: null, rate: 323 },
  { name: "Super Power 1.2 Ltr", opening: null, closing: null, rate: 1189 },
  { name: "Futura 1 Ltr", opening: null, closing: null, rate: 587 },
  { name: "Staring oil 1 Ltr", opening: null, closing: null, rate: 575 },
  { name: "Cng oil 1 Ltr", opening: null, closing: null, rate: 508 },
  { name: "4T green", opening: null, closing: null, rate: 403 },
  { name: "CRDI", opening: null, closing: null, rate: 335 },
];

export const DEFAULT_LUBES_RIGHT: LubeRow[] = [
  { name: "Grease ½ Kg", opening: null, closing: null, rate: 270 },
  { name: "Grease 1 Kg", opening: null, closing: null, rate: 432 },
  { name: "Pump Set Oil 3½ Ltr", opening: null, closing: null, rate: 941 },
  { name: "CNG 1 Ltr", opening: null, closing: null, rate: 310 },
  { name: "CNG 3 Ltr", opening: null, closing: null, rate: 955 },
  { name: "Break Oil ¼ Ltr", opening: null, closing: null, rate: 110 },
  { name: "Break Oil ½ Ltr", opening: null, closing: null, rate: 181 },
  { name: "MGO 2 Ltr", opening: null, closing: null, rate: 0 },
  { name: "MGO 2½ Ltr", opening: null, closing: null, rate: 300 },
  { name: "Staring Oil 1 Ltr", opening: null, closing: null, rate: 195 },
  { name: "Colant 1/2 Ltr", opening: null, closing: null, rate: 255 },
  { name: "Colant 1 Ltr", opening: null, closing: null, rate: 295 },
  { name: "Adon 5 ML", opening: null, closing: null, rate: 10 },
  { name: "Bullet 2.5 Ltr", opening: null, closing: null, rate: 0 },
  { name: "Bullet 3.5 Ltr", opening: null, closing: null, rate: 0 },
  { name: "Hyper sport", opening: null, closing: null, rate: 765 },
  { name: "Cng", opening: null, closing: null, rate: 465 },
];

export const round2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

export function splitRsPaise(amount: number): { rs: string; p: string } {
  const clean = round2(amount);
  const sign = clean < 0 ? "-" : "";
  const abs = Math.abs(clean);
  const totalPaise = Math.round(abs * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  return { rs: `${sign}${rupees}`, p: String(paise).padStart(2, "0") };
}

export function lubeSale(row: LubeRow): number {
  if (row.opening == null || row.closing == null) return 0;
  return Math.max(0, round2(row.opening - row.closing));
}

export function computeDailySheet(d: DailySheetData) {
  const diff = (rows: MeterRow[]) => rows.map((r) => round2(r.closing - r.opening));
  const sum = (xs: number[]) => round2(xs.reduce((a, b) => a + b, 0));

  const msDiffs = diff(d.ms);
  const xp95Diffs = diff(d.xp95);
  const hsdDiffs = diff(d.hsd);
  const cngDiffs = diff(d.cng);

  const msGross = sum(msDiffs);
  const xp95Gross = sum(xp95Diffs);
  const hsdGross = sum(hsdDiffs);
  const cngGross = sum(cngDiffs);

  const msNet = round2(msGross - d.testing.ms);
  const xp95Net = round2(xp95Gross - d.testing.xp95);
  const hsdNet = round2(hsdGross - d.testing.hsd);
  const cngNet = round2(cngGross - d.testing.cng);

  const msAmount = round2(msNet * d.rates.ms);
  const xp95Amount = round2(xp95Net * d.rates.xp95);
  const hsdAmount = round2(hsdNet * d.rates.hsd);
  const cngAmount = round2(cngNet * d.rates.cng);

  const lubesLeftCalc = d.lubesLeft.map((r) => {
    const qty = lubeSale(r);
    return { qty, total: round2(qty * r.rate) };
  });
  const lubesRightCalc = d.lubesRight.map((r) => {
    const qty = lubeSale(r);
    return { qty, total: round2(qty * r.rate) };
  });
  const lubesTotal = round2(
    lubesLeftCalc.reduce((a, x) => a + x.total, 0) +
      lubesRightCalc.reduce((a, x) => a + x.total, 0),
  );

  const digitalTotal = round2(
    d.digital.paytm +
      d.digital.paytmCard +
      d.digital.ags +
      d.digital.pinelabs +
      d.digital.xtraPower +
      d.digital.other,
  );
  const creditCardAmount = d.particulars.linkDigitalToCard
    ? digitalTotal
    : round2(d.particulars.creditCard);

  const grossTotal = round2(
    msAmount +
      xp95Amount +
      hsdAmount +
      cngAmount +
      lubesTotal +
      d.particulars.puc +
      d.particulars.lastBalance +
      d.particulars.customerDeposit,
  );

  const balNextSm = round2(
    grossTotal -
      d.particulars.creditSales -
      creditCardAmount -
      d.particulars.expenses -
      d.particulars.cashDeposit,
  );

  return {
    msDiffs,
    xp95Diffs,
    hsdDiffs,
    cngDiffs,
    msGross,
    xp95Gross,
    hsdGross,
    cngGross,
    msNet,
    xp95Net,
    hsdNet,
    cngNet,
    msPlusXp95: round2(msNet + xp95Net),
    msStockTotal: round2(d.tanks.tankA.stock + d.tanks.tankB.stock + d.tanks.tankD.stock),
    bankTotal: round2(d.bank.bank1 + d.bank.bank2 + d.bank.balance),
    lubesLeftCalc,
    lubesRightCalc,
    lubesTotal,
    msAmount,
    xp95Amount,
    hsdAmount,
    cngAmount,
    grossTotal,
    creditCardAmount,
    balNextSm,
    digitalTotal,
  };
}

function nozzleSpan(s: AppData, fuel: FuelType, prefix: string, count: number): MeterRow[] {
  const list = s.nozzles.filter((n) => n.fuel === fuel);
  return Array.from({ length: count }, (_, idx) => {
    const n = list[idx];
    if (!n) return { label: `${prefix}-${idx + 1}`, opening: 0, closing: 0 };
    const sh1 = s.readings.find((r) => r.nozzleId === n.id && r.shift === 1);
    const sh2 = s.readings.find((r) => r.nozzleId === n.id && r.shift === 2);
    const sh3 = s.readings.find((r) => r.nozzleId === n.id && r.shift === 3);
    const opening = sh1?.opening ?? sh2?.opening ?? 0;
    const closing = sh3?.closing ?? sh2?.closing ?? sh1?.closing ?? opening;
    return { label: `${prefix}-${idx + 1}`, opening: round2(opening), closing: round2(closing) };
  });
}

function testingByFuel(s: AppData, fuel: FuelType): number {
  const ids = new Set(s.nozzles.filter((n) => n.fuel === fuel).map((n) => n.id));
  return round2(s.testing.filter((t) => ids.has(t.nozzleId)).reduce((a, t) => a + t.qty, 0));
}

function supplyKl(s: AppData, tankId: TankId): number {
  const litres = s.purchases
    .filter((p) => p.date === TODAY && p.tankId === tankId)
    .reduce((a, p) => a + p.qty, 0);
  return round2(litres / 1000);
}

export function buildDailySheetFromStore(s: AppData, name = "Rajesh Malhotra"): DailySheetData {
  const totals = dayTotals(s);
  const drawer = drawerSummary(s);
  const tankData = (id: TankId) => {
    const t = tankToday(s, id);
    const dipCm = t.dip != null ? round2((t.dip / 40000) * 200) : round2((t.book / 40000) * 200);
    return { dip: dipCm, stock: Math.round(t.book) };
  };
  return {
    id: `ds-${TODAY}`,
    date: TODAY,
    name,
    rates: { ms: s.prices.MS, xp95: s.prices.XP95, hsd: s.prices.HSD, cng: 86.98 },
    tanks: {
      tankA: tankData("ms1"),
      tankB: tankData("ms2"),
      tankD: tankData("ms3"),
      xp95: tankData("xp95"),
      hsd: tankData("hsd"),
    },
    ms: nozzleSpan(s, "MS", "MS", 16),
    xp95: nozzleSpan(s, "XP95", "XP95", 4),
    hsd: nozzleSpan(s, "HSD", "HSD", 4),
    cng: Array.from({ length: 8 }, (_, i) => ({ label: `CNG-${i + 1}`, opening: 0, closing: 0 })),
    testing: {
      ms: testingByFuel(s, "MS"),
      xp95: testingByFuel(s, "XP95"),
      hsd: testingByFuel(s, "HSD"),
      cng: 0,
      hsdNote: "",
    },
    bank: { bank1: drawer.bank, bank2: 0, balance: Math.max(0, round2(drawer.expected)) },
    lubesLeft: structuredClone(DEFAULT_LUBES_LEFT),
    lubesRight: structuredClone(DEFAULT_LUBES_RIGHT),
    particulars: {
      puc: 0,
      lastBalance: round2(drawer.opening),
      customerDeposit: 0,
      customerDepositNote: "",
      creditSales: round2(totals.credit),
      creditCard: round2(totals.upi + totals.card),
      linkDigitalToCard: true,
      expenses: round2(todayExpenses(s)),
      cashDeposit: round2(drawer.caCash),
    },
    supply: {
      msA: supplyKl(s, "ms1"),
      msB: supplyKl(s, "ms2"),
      msD: supplyKl(s, "ms3"),
      xp95C: supplyKl(s, "xp95"),
      hsd: supplyKl(s, "hsd"),
    },
    digital: {
      paytm: round2(totals.upi),
      paytmCard: round2(totals.card),
      ags: 0,
      pinelabs: 0,
      xtraPower: 0,
      other: 0,
    },
  };
}

export function buildBlankDailySheet(date = TODAY, name = ""): DailySheetData {
  return {
    id: `ds-${date}`,
    date,
    name,
    rates: { ms: 0, xp95: 0, hsd: 0, cng: 0 },
    tanks: {
      tankA: { dip: 0, stock: 0 },
      tankB: { dip: 0, stock: 0 },
      tankD: { dip: 0, stock: 0 },
      xp95: { dip: 0, stock: 0 },
      hsd: { dip: 0, stock: 0 },
    },
    ms: Array.from({ length: 16 }, (_, i) => ({ label: `MS-${i + 1}`, opening: 0, closing: 0 })),
    xp95: Array.from({ length: 4 }, (_, i) => ({ label: `XP95-${i + 1}`, opening: 0, closing: 0 })),
    hsd: Array.from({ length: 4 }, (_, i) => ({ label: `HSD-${i + 1}`, opening: 0, closing: 0 })),
    cng: Array.from({ length: 8 }, (_, i) => ({ label: `CNG-${i + 1}`, opening: 0, closing: 0 })),
    testing: { ms: 0, xp95: 0, hsd: 0, cng: 0, hsdNote: "" },
    bank: { bank1: 0, bank2: 0, balance: 0 },
    lubesLeft: structuredClone(DEFAULT_LUBES_LEFT),
    lubesRight: structuredClone(DEFAULT_LUBES_RIGHT),
    particulars: {
      puc: 0,
      lastBalance: 0,
      customerDeposit: 0,
      customerDepositNote: "",
      creditSales: 0,
      creditCard: 0,
      linkDigitalToCard: true,
      expenses: 0,
      cashDeposit: 0,
    },
    supply: { msA: 0, msB: 0, msD: 0, xp95C: 0, hsd: 0 },
    digital: { paytm: 0, paytmCard: 0, ags: 0, pinelabs: 0, xtraPower: 0, other: 0 },
  };
}

export function dailySheetToCsv(d: DailySheetData): string {
  const c = computeDailySheet(d);
  const rows: (string | number)[][] = [
    ["RAMASHRAM SERVICE STATION - DAILY SHEET"],
    ["Date", d.date, "Name", d.name],
    [],
    ["RATES", "MS", d.rates.ms, "XP-95", d.rates.xp95, "HSD", d.rates.hsd, "CNG", d.rates.cng],
    [],
    ["NOZZLE READINGS", "Nozzle", "Opening", "Closing", "Difference"],
    ...d.ms.map((r, i) => ["MS", r.label, r.opening, r.closing, c.msDiffs[i] ?? 0]),
    ["MS SUMMARY", "Total Sale", c.msGross, "Testing", d.testing.ms, "Net Sale", c.msNet],
    ...d.xp95.map((r, i) => ["XP95", r.label, r.opening, r.closing, c.xp95Diffs[i] ?? 0]),
    ["XP95 SUMMARY", "Total Sale", c.xp95Gross, "Testing", d.testing.xp95, "Net Sale", c.xp95Net],
    ...d.hsd.map((r, i) => ["HSD", r.label, r.opening, r.closing, c.hsdDiffs[i] ?? 0]),
    ["HSD SUMMARY", "Total Sale", c.hsdGross, "Testing", d.testing.hsd, "Net Sale", c.hsdNet],
    ...d.cng.map((r, i) => ["CNG", r.label, r.opening, r.closing, c.cngDiffs[i] ?? 0]),
    ["CNG SUMMARY", "Total Sale", c.cngGross, "Testing", d.testing.cng, "Net Sale", c.cngNet],
    [],
    ["SALES PARTICULARS", "Qty", "Amount (Rs)"],
    ["MS", c.msNet, c.msAmount],
    ["XP-95", c.xp95Net, c.xp95Amount],
    ["HSD", c.hsdNet, c.hsdAmount],
    ["CNG", c.cngNet, c.cngAmount],
    ["Lubes", "", c.lubesTotal],
    ["P.U.C.", "", d.particulars.puc],
    ["Last Balance", "", d.particulars.lastBalance],
    [
      "Customers Deposit / Tyre deposit",
      d.particulars.customerDepositNote,
      d.particulars.customerDeposit,
    ],
    ["TOTAL", "", c.grossTotal],
    ["Credit Sales", "", d.particulars.creditSales],
    ["Credit Card", "", c.creditCardAmount],
    ["Expenses", "", d.particulars.expenses],
    ["Cash Deposit", "", d.particulars.cashDeposit],
    ["Bal. Next S.M", "", c.balNextSm],
    [],
    [
      "DIGITAL BREAKDOWN",
      "PAYTM",
      d.digital.paytm,
      "PAYTM CARD",
      d.digital.paytmCard,
      "AGS",
      d.digital.ags,
      "PINELABS",
      d.digital.pinelabs,
      "XtraPower",
      d.digital.xtraPower,
      "TOTAL",
      c.digitalTotal,
    ],
  ];
  return rows.map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(",")).join("\n");
}
