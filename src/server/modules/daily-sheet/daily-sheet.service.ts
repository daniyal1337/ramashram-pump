import "server-only";

import { Prisma, type DigitalTerminalProvider } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import { assertPermission, type AuthContext } from "@/server/modules/auth/rbac";
import type {
  DigitalPaymentsInput,
  LubeSaleInput,
  UpsertDailySheetInput,
} from "./daily-sheet.schema";

function toNumber(val: Prisma.Decimal | number | null | undefined): number {
  if (val == null) return 0;
  return Number(val);
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function getTodayDateOnly(): string {
  return formatDateOnly(new Date());
}

export interface NozzleReadingRow {
  nozzleId: string | null;
  label: string;
  opening: number;
  closing: number;
  difference: number;
}

export interface FuelNozzleSection {
  rows: NozzleReadingRow[];
  totalSale: number;
  testing: number;
  netSale: number;
}

export interface ComputedLubeRow {
  productId: string | null;
  name: string;
  opening: number | null;
  closing: number | null;
  totalSale: number;
  rate: number;
  total: number;
}

export interface DailySheetPayload {
  source: "saved" | "live";
  id: string | null;
  version: number | null;
  locked: boolean;
  kpis: {
    msXp95NetLitres: number;
    hsdNetLitres: number;
    cngNetKg: number;
    grossTotal: number;
    lubesTotal: number;
    digitalCardTotal: number;
    creditTotal: number;
    cashDeposit: number;
    balNextSm: number;
  };
  header: {
    date: string;
    managerName: string;
  };
  fuelRates: {
    MS: number;
    XP95: number;
    HSD: number;
    CNG: number;
  };
  tankStocks: {
    tankA: { dip: number; stock: number };
    tankB: { dip: number; stock: number };
    tankD: { dip: number; stock: number };
    msTotal: number;
    xp95: { dip: number; stock: number };
    hsd: { dip: number; stock: number };
  };
  totalSales: {
    msXp95Litres: number;
    hsdLitres: number;
    cngKg: number;
  };
  nozzleReadings: {
    MS: FuelNozzleSection;
    XP95: FuelNozzleSection;
    HSD: FuelNozzleSection;
    CNG: FuelNozzleSection;
  };
  bankSummary: {
    bank1: number;
    bank2: number;
    balance: number;
    totalAmount: number;
  };
  lubes: ComputedLubeRow[];
  lubesTotal: number;
  salesParticulars: {
    ms: number;
    xp95: number;
    hsd: number;
    cng: number;
    lubes: number;
    puc: number;
    lastBalance: number;
    customersDepositTyre: number;
    customersDepositTyreNote: string | null;
    grossTotal: number;
    creditSales: number;
    creditCard: number;
    expenses: number;
    cashDeposit: number;
    balNextSm: number;
  };
  autoLinkDigitalToCreditCard: boolean;
  testingSummary: {
    MS: number;
    XP95: number;
    HSD: number;
  };
  supplyReceived: {
    ms: { A: number; B: number; D: number };
    xp95: { C: number };
    hsd: number;
  };
  digitalPayments: {
    paytm: number;
    paytmCard: number;
    ags: number;
    pinelabs: number;
    xtraPower: number;
    other: number;
    total: number;
  };
}

interface RawLiveData {
  date: string;
  managerName: string;
  fuelRates: { MS: number; XP95: number; HSD: number; CNG: number };
  tanks: {
    tankA: { dip: number; stock: number };
    tankB: { dip: number; stock: number };
    tankD: { dip: number; stock: number };
    xp95: { dip: number; stock: number };
    hsd: { dip: number; stock: number };
  };
  nozzleRows: {
    MS: { nozzleId: string | null; label: string; opening: number; closing: number }[];
    XP95: { nozzleId: string | null; label: string; opening: number; closing: number }[];
    HSD: { nozzleId: string | null; label: string; opening: number; closing: number }[];
    CNG: { nozzleId: string | null; label: string; opening: number; closing: number }[];
  };
  testing: { MS: number; XP95: number; HSD: number; CNG: number };
  supply: { ms: { A: number; B: number; D: number }; xp95: { C: number }; hsd: number };
  creditSales: number;
  expenses: number;
  cashDeposit: number;
  digitalPayments: DigitalPaymentsInput;
  lubes: LubeSaleInput[];
}

export interface SheetOverrides {
  id: string | null;
  version: number | null;
  locked: boolean;
  autoLinkDigitalToCreditCard: boolean;
  puc: number;
  lastBalance: number;
  customersDepositTyre: number;
  customersDepositTyreNote: string | null;
  lubes?: LubeSaleInput[] | undefined;
  digitalPayments?: DigitalPaymentsInput | undefined;
}

export function buildNozzleSection(
  rows: { nozzleId: string | null; label: string; opening: number; closing: number }[],
  testingQty: number,
): FuelNozzleSection {
  const computedRows = rows.map((r) => ({
    nozzleId: r.nozzleId,
    label: r.label,
    opening: round2(r.opening),
    closing: round2(r.closing),
    difference: round2(r.closing - r.opening),
  }));
  const totalSale = round2(computedRows.reduce((acc, r) => acc + r.difference, 0));
  const testing = round2(testingQty);
  const netSale = round2(totalSale - testing);
  return { rows: computedRows, totalSale, testing, netSale };
}

export function computeDailySheetPayload(
  source: "saved" | "live",
  raw: RawLiveData,
  overrides?: SheetOverrides,
): DailySheetPayload {
  const msSection = buildNozzleSection(raw.nozzleRows.MS, raw.testing.MS);
  const xp95Section = buildNozzleSection(raw.nozzleRows.XP95, raw.testing.XP95);
  const hsdSection = buildNozzleSection(raw.nozzleRows.HSD, raw.testing.HSD);
  const cngSection = buildNozzleSection(raw.nozzleRows.CNG, raw.testing.CNG);

  const msAmount = round2(msSection.netSale * raw.fuelRates.MS);
  const xp95Amount = round2(xp95Section.netSale * raw.fuelRates.XP95);
  const hsdAmount = round2(hsdSection.netSale * raw.fuelRates.HSD);
  const cngAmount = round2(cngSection.netSale * raw.fuelRates.CNG);

  const lubeSource = overrides?.lubes ?? raw.lubes;
  const lubes: ComputedLubeRow[] = lubeSource.map((item) => {
    const qty =
      item.opening == null || item.closing == null
        ? 0
        : Math.max(0, round2(item.opening - item.closing));
    const rate = round2(item.rate);
    return {
      productId: item.productId ?? null,
      name: item.name ?? item.skuCode ?? "Lube Item",
      opening: item.opening,
      closing: item.closing,
      totalSale: qty,
      rate,
      total: round2(qty * rate),
    };
  });
  const lubesTotal = round2(lubes.reduce((acc, row) => acc + row.total, 0));

  const digitalSrc = overrides?.digitalPayments ?? raw.digitalPayments;
  const digitalTotal = round2(
    digitalSrc.paytm +
      digitalSrc.paytmCard +
      digitalSrc.ags +
      digitalSrc.pinelabs +
      digitalSrc.xtraPower +
      digitalSrc.other,
  );

  const autoLinkDigital = overrides?.autoLinkDigitalToCreditCard ?? true;
  const puc = round2(overrides?.puc ?? 0);
  const lastBalance = round2(overrides?.lastBalance ?? 0);
  const customersDepositTyre = round2(overrides?.customersDepositTyre ?? 0);
  const customersDepositTyreNote = overrides?.customersDepositTyreNote ?? null;

  const grossTotal = round2(
    msAmount +
      xp95Amount +
      hsdAmount +
      cngAmount +
      lubesTotal +
      puc +
      lastBalance +
      customersDepositTyre,
  );

  const creditCard = autoLinkDigital ? digitalTotal : 0;
  const creditSales = round2(raw.creditSales);
  const expenses = round2(raw.expenses);
  const cashDeposit = round2(raw.cashDeposit);

  const balNextSm = round2(
    grossTotal - creditSales - creditCard - expenses - cashDeposit,
  );

  const msXp95NetLitres = round2(msSection.netSale + xp95Section.netSale);
  const msTotalStock = round2(
    raw.tanks.tankA.stock + raw.tanks.tankB.stock + raw.tanks.tankD.stock,
  );

  const bank1 = round2(cashDeposit);
  const bank2 = 0;
  const balance = Math.max(0, balNextSm);
  const bankTotalAmount = round2(bank1 + bank2 + balance);

  return {
    source,
    id: overrides?.id ?? null,
    version: overrides?.version ?? null,
    locked: overrides?.locked ?? false,
    kpis: {
      msXp95NetLitres,
      hsdNetLitres: hsdSection.netSale,
      cngNetKg: cngSection.netSale,
      grossTotal,
      lubesTotal,
      digitalCardTotal: digitalTotal,
      creditTotal: creditSales,
      cashDeposit,
      balNextSm,
    },
    header: {
      date: raw.date,
      managerName: raw.managerName,
    },
    fuelRates: raw.fuelRates,
    tankStocks: {
      tankA: raw.tanks.tankA,
      tankB: raw.tanks.tankB,
      tankD: raw.tanks.tankD,
      msTotal: msTotalStock,
      xp95: raw.tanks.xp95,
      hsd: raw.tanks.hsd,
    },
    totalSales: {
      msXp95Litres: msXp95NetLitres,
      hsdLitres: hsdSection.netSale,
      cngKg: cngSection.netSale,
    },
    nozzleReadings: {
      MS: msSection,
      XP95: xp95Section,
      HSD: hsdSection,
      CNG: cngSection,
    },
    bankSummary: {
      bank1,
      bank2,
      balance,
      totalAmount: bankTotalAmount,
    },
    lubes,
    lubesTotal,
    salesParticulars: {
      ms: msAmount,
      xp95: xp95Amount,
      hsd: hsdAmount,
      cng: cngAmount,
      lubes: lubesTotal,
      puc,
      lastBalance,
      customersDepositTyre,
      customersDepositTyreNote,
      grossTotal,
      creditSales,
      creditCard,
      expenses,
      cashDeposit,
      balNextSm,
    },
    autoLinkDigitalToCreditCard: autoLinkDigital,
    testingSummary: {
      MS: msSection.testing,
      XP95: xp95Section.testing,
      HSD: hsdSection.testing,
    },
    supplyReceived: raw.supply,
    digitalPayments: {
      paytm: round2(digitalSrc.paytm),
      paytmCard: round2(digitalSrc.paytmCard),
      ags: round2(digitalSrc.ags),
      pinelabs: round2(digitalSrc.pinelabs),
      xtraPower: round2(digitalSrc.xtraPower),
      other: round2(digitalSrc.other),
      total: digitalTotal,
    },
  };
}

async function aggregateLiveRawData(
  ctx: AuthContext,
  dateStr: string,
): Promise<RawLiveData> {
  const db = getDb();
  const businessDate = parseDateOnly(dateStr);
  const endOfDay = new Date(`${dateStr}T23:59:59.999Z`);

  const [
    fuelPrices,
    tanks,
    nozzles,
    shiftReadings,
    fuelTestings,
    deliveries,
    creditSalesAgg,
    digitalPayments,
    expensesAgg,
    caDepositsAgg,
    lubeProducts,
  ] = await Promise.all([
    db.fuelPrice.findMany({
      where: { stationId: ctx.stationId, effectiveFrom: { lte: endOfDay } },
      orderBy: { effectiveFrom: "desc" },
    }),
    db.tank.findMany({
      where: { stationId: ctx.stationId },
      include: {
        dips: {
          where: { businessDate },
          orderBy: { recordedAt: "desc" },
          take: 1,
        },
      },
      orderBy: { code: "asc" },
    }),
    db.nozzle.findMany({
      where: { pump: { stationId: ctx.stationId }, isActive: true },
      orderBy: [{ fuelType: "asc" }, { displayCode: "asc" }],
    }),
    db.nozzleShiftReading.findMany({
      where: {
        shiftInstance: { stationId: ctx.stationId, businessDate },
      },
      include: {
        shiftInstance: { select: { shiftNumber: true } },
      },
      orderBy: { shiftInstance: { shiftNumber: "asc" } },
    }),
    db.fuelTesting.findMany({
      where: {
        shiftInstance: { stationId: ctx.stationId, businessDate },
      },
      include: {
        nozzle: { select: { fuelType: true } },
      },
    }),
    db.fuelDelivery.findMany({
      where: {
        deliveryDate: businessDate,
        tank: { stationId: ctx.stationId },
      },
      include: {
        tank: { select: { code: true } },
      },
    }),
    db.creditTransaction.aggregate({
      where: {
        businessDate,
        txType: "SALE",
        customer: { stationId: ctx.stationId },
      },
      _sum: { amount: true },
    }),
    db.digitalPayment.findMany({
      where: { stationId: ctx.stationId, businessDate },
      select: { channel: true, amount: true },
    }),
    db.expense.aggregate({
      where: { stationId: ctx.stationId, businessDate },
      _sum: { amount: true },
    }),
    db.caDeposit.aggregate({
      where: {
        status: "CONFIRMED",
        shiftInstance: { stationId: ctx.stationId, businessDate },
      },
      _sum: { amount: true },
    }),
    db.lubeProduct.findMany({
      where: { stationId: ctx.stationId, isActive: true },
      orderBy: { canonicalName: "asc" },
    }),
  ]);

  // Latest rate per fuel type
  const fuelRates = { MS: 0, XP95: 0, HSD: 0, CNG: 0 };
  const seenFuel = new Set<string>();
  for (const fp of fuelPrices) {
    if (!seenFuel.has(fp.fuelType)) {
      seenFuel.add(fp.fuelType);
      fuelRates[fp.fuelType] = round2(toNumber(fp.ratePerUnit));
    }
  }

  // Group readings by nozzleId (earliest opening, latest closing)
  const readingsByNozzle = new Map<string, { opening: number; closing: number }>();
  for (const r of shiftReadings) {
    const opening = toNumber(r.openingMeter);
    const closing = r.closingMeter != null ? toNumber(r.closingMeter) : opening;
    const existing = readingsByNozzle.get(r.nozzleId);
    if (!existing) {
      readingsByNozzle.set(r.nozzleId, { opening, closing });
    } else {
      existing.closing = closing;
    }
  }

  const nozzleRows: RawLiveData["nozzleRows"] = { MS: [], XP95: [], HSD: [], CNG: [] };
  const grossSalesByTank = new Map<string, number>();

  for (const n of nozzles) {
    const rd = readingsByNozzle.get(n.id) ?? { opening: 0, closing: 0 };
    const row = {
      nozzleId: n.id,
      label: n.displayCode,
      opening: round2(rd.opening),
      closing: round2(rd.closing),
    };
    nozzleRows[n.fuelType].push(row);

    // Note: Testing fuel is deducted from sales, NOT from tank book stock.
    if (n.tankId) {
      const grossDiff = Math.max(0, rd.closing - rd.opening);
      grossSalesByTank.set(n.tankId, (grossSalesByTank.get(n.tankId) ?? 0) + grossDiff);
    }
  }

  // Deliveries by tank code (in KL)
  const deliveryLitresByTankId = new Map<string, number>();
  const supply = { ms: { A: 0, B: 0, D: 0 }, xp95: { C: 0 }, hsd: 0 };
  for (const del of deliveries) {
    const qty = toNumber(del.qtyLitres);
    deliveryLitresByTankId.set(
      del.tankId,
      (deliveryLitresByTankId.get(del.tankId) ?? 0) + qty,
    );
    const code = del.tank.code.toLowerCase();
    const kl = round2(qty / 1000);
    if (code === "ms1" || code === "a") supply.ms.A = round2(supply.ms.A + kl);
    else if (code === "ms2" || code === "b") supply.ms.B = round2(supply.ms.B + kl);
    else if (code === "ms3" || code === "d") supply.ms.D = round2(supply.ms.D + kl);
    else if (code === "xp95" || code === "c") supply.xp95.C = round2(supply.xp95.C + kl);
    else if (code === "hsd") supply.hsd = round2(supply.hsd + kl);
  }

  // Tanks: book stock = openingStockLitres + deliveries - grossSales (NOT deducting testing!)
  const tankEntry = (codes: string[]) => {
    const t = tanks.find((x) => codes.includes(x.code.toLowerCase()));
    if (!t) return { dip: 0, stock: 0 };
    const latestDip = t.dips[0];
    const dip = latestDip ? round2(toNumber(latestDip.physicalDipLitres)) : 0;
    const bookStock = latestDip
      ? round2(toNumber(latestDip.bookStockLitres))
      : round2(
          toNumber(t.openingStockLitres) +
            (deliveryLitresByTankId.get(t.id) ?? 0) -
            (grossSalesByTank.get(t.id) ?? 0),
        );
    return { dip, stock: bookStock };
  };

  // Testing by fuel
  const testing = { MS: 0, XP95: 0, HSD: 0, CNG: 0 };
  for (const ft of fuelTestings) {
    testing[ft.nozzle.fuelType] = round2(testing[ft.nozzle.fuelType] + toNumber(ft.qty));
  }

  // Digital payments by channel
  const digitalPaymentsAgg: DigitalPaymentsInput = {
    paytm: 0,
    paytmCard: 0,
    ags: 0,
    pinelabs: 0,
    xtraPower: 0,
    other: 0,
  };
  for (const dp of digitalPayments) {
    const amt = toNumber(dp.amount);
    if (dp.channel === "PAYTM") digitalPaymentsAgg.paytm = round2(digitalPaymentsAgg.paytm + amt);
    else if (dp.channel === "XTRA_POWER") {
      digitalPaymentsAgg.xtraPower = round2(digitalPaymentsAgg.xtraPower + amt);
    } else if (dp.channel === "ICICI_PINELABS") {
      digitalPaymentsAgg.pinelabs = round2(digitalPaymentsAgg.pinelabs + amt);
    } else {
      digitalPaymentsAgg.other = round2(digitalPaymentsAgg.other + amt);
    }
  }

  const lubes: LubeSaleInput[] = lubeProducts.map((p) => ({
    productId: p.id,
    skuCode: p.skuCode,
    name: p.canonicalName,
    opening: null,
    closing: null,
    rate: round2(toNumber(p.defaultRate)),
  }));

  return {
    date: dateStr,
    managerName: ctx.fullName,
    fuelRates,
    tanks: {
      tankA: tankEntry(["ms1", "a"]),
      tankB: tankEntry(["ms2", "b"]),
      tankD: tankEntry(["ms3", "d"]),
      xp95: tankEntry(["xp95", "c"]),
      hsd: tankEntry(["hsd"]),
    },
    nozzleRows,
    testing,
    supply,
    creditSales: round2(toNumber(creditSalesAgg._sum.amount)),
    expenses: round2(toNumber(expensesAgg._sum.amount)),
    cashDeposit: round2(toNumber(caDepositsAgg._sum.amount)),
    digitalPayments: digitalPaymentsAgg,
    lubes,
  };
}

function digitalTerminalsToInput(
  terminals: { provider: DigitalTerminalProvider; amount: Prisma.Decimal }[],
): DigitalPaymentsInput {
  const result: DigitalPaymentsInput = {
    paytm: 0,
    paytmCard: 0,
    ags: 0,
    pinelabs: 0,
    xtraPower: 0,
    other: 0,
  };
  for (const t of terminals) {
    const amt = round2(toNumber(t.amount));
    if (t.provider === "PAYTM") result.paytm = amt;
    else if (t.provider === "PAYTM_CARD") result.paytmCard = amt;
    else if (t.provider === "AGS") result.ags = amt;
    else if (t.provider === "PINELABS") result.pinelabs = amt;
    else if (t.provider === "XTRAPOWER") result.xtraPower = amt;
    else result.other = amt;
  }
  return result;
}

export async function getDailySheet(
  ctx: AuthContext,
  dateStr?: string,
): Promise<DailySheetPayload> {
  assertPermission(ctx, "daily_sheet:read");
  const targetDate = dateStr ?? getTodayDateOnly();
  const db = getDb();

  const [raw, saved] = await Promise.all([
    aggregateLiveRawData(ctx, targetDate),
    db.dailySheet.findUnique({
      where: {
        stationId_businessDate: {
          stationId: ctx.stationId,
          businessDate: parseDateOnly(targetDate),
        },
      },
      include: {
        lubeSales: {
          include: {
            product: { select: { id: true, skuCode: true, canonicalName: true } },
          },
        },
        digitalTerminals: true,
      },
    }),
  ]);

  if (!saved) {
    return computeDailySheetPayload("live", raw);
  }

  const lubes: LubeSaleInput[] | undefined =
    saved.lubeSales.length > 0
      ? saved.lubeSales.map((ls) => ({
          productId: ls.productId,
          skuCode: ls.product.skuCode,
          name: ls.product.canonicalName,
          opening: toNumber(ls.opening),
          closing: toNumber(ls.closing),
          rate: toNumber(ls.rate),
        }))
      : undefined;

  const digitalPayments: DigitalPaymentsInput | undefined =
    saved.digitalTerminals.length > 0
      ? digitalTerminalsToInput(saved.digitalTerminals)
      : undefined;

  return computeDailySheetPayload("saved", raw, {
    id: saved.id,
    version: saved.version,
    locked: saved.locked,
    autoLinkDigitalToCreditCard: saved.autoLinkDigital,
    puc: toNumber(saved.pucAmount),
    lastBalance: toNumber(saved.lastBalance),
    customersDepositTyre: toNumber(saved.tyreDepositAmount),
    customersDepositTyreNote: saved.tyreDepositNote,
    lubes,
    digitalPayments,
  });
}

export async function syncDailySheet(
  ctx: AuthContext,
  dateStr: string,
): Promise<DailySheetPayload> {
  assertPermission(ctx, "daily_sheet:read");
  const raw = await aggregateLiveRawData(ctx, dateStr);
  return computeDailySheetPayload("live", raw);
}

export async function saveDailySheet(
  ctx: AuthContext,
  input: UpsertDailySheetInput,
): Promise<DailySheetPayload> {
  assertPermission(ctx, "daily_sheet:write");
  const db = getDb();
  const businessDate = parseDateOnly(input.date);

  const raw = await aggregateLiveRawData(ctx, input.date);
  const computed = computeDailySheetPayload("saved", raw, {
    id: null,
    version: null,
    locked: false,
    autoLinkDigitalToCreditCard: input.autoLinkDigitalToCreditCard,
    puc: input.puc,
    lastBalance: input.lastBalance,
    customersDepositTyre: input.customersDepositTyre,
    customersDepositTyreNote: input.customersDepositTyreNote ?? null,
    lubes: input.lubes,
    digitalPayments: input.digitalPayments,
  });

  const savedResult = await db.$transaction(async (tx) => {
    const existing = await tx.dailySheet.findUnique({
      where: {
        stationId_businessDate: {
          stationId: ctx.stationId,
          businessDate,
        },
      },
    });

    const beforeState = existing
      ? {
          id: existing.id,
          businessDate: formatDateOnly(existing.businessDate),
          lubesTotal: toNumber(existing.lubesTotal),
          pucAmount: toNumber(existing.pucAmount),
          lastBalance: toNumber(existing.lastBalance),
          tyreDepositAmount: toNumber(existing.tyreDepositAmount),
          tyreDepositNote: existing.tyreDepositNote,
          autoLinkDigital: existing.autoLinkDigital,
          version: existing.version,
        }
      : null;

    const upserted = await tx.dailySheet.upsert({
      where: {
        stationId_businessDate: {
          stationId: ctx.stationId,
          businessDate,
        },
      },
      create: {
        stationId: ctx.stationId,
        businessDate,
        lubesTotal: computed.lubesTotal,
        nfrPrevBalance: round2(input.nfrPrevBalance ?? 0),
        pucAmount: round2(input.puc),
        lastBalance: round2(input.lastBalance),
        tyreDepositAmount: round2(input.customersDepositTyre),
        tyreDepositNote: input.customersDepositTyreNote ?? null,
        autoLinkDigital: input.autoLinkDigitalToCreditCard,
      },
      update: {
        lubesTotal: computed.lubesTotal,
        nfrPrevBalance: round2(input.nfrPrevBalance ?? 0),
        pucAmount: round2(input.puc),
        lastBalance: round2(input.lastBalance),
        tyreDepositAmount: round2(input.customersDepositTyre),
        tyreDepositNote: input.customersDepositTyreNote ?? null,
        autoLinkDigital: input.autoLinkDigitalToCreditCard,
        version: { increment: 1 },
      },
    });

    if (input.lubes && input.lubes.length > 0) {
      const validLubes = input.lubes.filter(
        (l): l is LubeSaleInput & { productId: string } =>
          typeof l.productId === "string" && l.productId.length > 0,
      );
      for (const l of validLubes) {
        await tx.lubeDailySale.upsert({
          where: {
            sheetId_productId: { sheetId: upserted.id, productId: l.productId },
          },
          create: {
            sheetId: upserted.id,
            productId: l.productId,
            opening: round2(l.opening ?? 0),
            closing: round2(l.closing ?? 0),
            rate: round2(l.rate),
          },
          update: {
            opening: round2(l.opening ?? 0),
            closing: round2(l.closing ?? 0),
            rate: round2(l.rate),
          },
        });
      }
    }

    if (input.digitalPayments) {
      const providers: [DigitalTerminalProvider, number][] = [
        ["PAYTM", input.digitalPayments.paytm],
        ["PAYTM_CARD", input.digitalPayments.paytmCard],
        ["AGS", input.digitalPayments.ags],
        ["PINELABS", input.digitalPayments.pinelabs],
        ["XTRAPOWER", input.digitalPayments.xtraPower],
        ["OTHER", input.digitalPayments.other],
      ];
      for (const [provider, amount] of providers) {
        await tx.dailyDigitalTerminal.upsert({
          where: {
            sheetId_provider: { sheetId: upserted.id, provider },
          },
          create: {
            sheetId: upserted.id,
            provider,
            amount: round2(amount),
          },
          update: {
            amount: round2(amount),
          },
        });
      }
    }

    const afterState = {
      id: upserted.id,
      businessDate: formatDateOnly(upserted.businessDate),
      lubesTotal: toNumber(upserted.lubesTotal),
      pucAmount: toNumber(upserted.pucAmount),
      lastBalance: toNumber(upserted.lastBalance),
      tyreDepositAmount: toNumber(upserted.tyreDepositAmount),
      tyreDepositNote: upserted.tyreDepositNote,
      autoLinkDigital: upserted.autoLinkDigital,
      version: upserted.version,
    };

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: existing ? "DAILY_SHEET_UPDATED" : "DAILY_SHEET_CREATED",
        entityType: "DailySheet",
        entityId: upserted.id,
        beforeState: beforeState ?? Prisma.JsonNull,
        afterState,
      },
    });

    return upserted;
  });

  return {
    ...computed,
    id: savedResult.id,
    version: savedResult.version,
    locked: savedResult.locked,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  return `"${str.replaceAll('"', '""')}"`;
}

export function dailySheetPayloadToCsv(d: DailySheetPayload): string {
  const rows: (string | number | null)[][] = [
    ["RAMASHRAM SERVICE STATION - DAILY SHEET"],
    ["Date", d.header.date, "Manager", d.header.managerName, "Source", d.source],
    [],
    ["RATES", "MS", d.fuelRates.MS, "XP-95", d.fuelRates.XP95, "HSD", d.fuelRates.HSD, "CNG", d.fuelRates.CNG],
    [],
    ["NOZZLE READINGS", "Nozzle", "Opening", "Closing", "Difference"],
    ...d.nozzleReadings.MS.rows.map((r) => ["MS", r.label, r.opening, r.closing, r.difference]),
    ["MS SUMMARY", "Total Sale", d.nozzleReadings.MS.totalSale, "Testing", d.nozzleReadings.MS.testing, "Net Sale", d.nozzleReadings.MS.netSale],
    ...d.nozzleReadings.XP95.rows.map((r) => ["XP95", r.label, r.opening, r.closing, r.difference]),
    ["XP95 SUMMARY", "Total Sale", d.nozzleReadings.XP95.totalSale, "Testing", d.nozzleReadings.XP95.testing, "Net Sale", d.nozzleReadings.XP95.netSale],
    ...d.nozzleReadings.HSD.rows.map((r) => ["HSD", r.label, r.opening, r.closing, r.difference]),
    ["HSD SUMMARY", "Total Sale", d.nozzleReadings.HSD.totalSale, "Testing", d.nozzleReadings.HSD.testing, "Net Sale", d.nozzleReadings.HSD.netSale],
    ...d.nozzleReadings.CNG.rows.map((r) => ["CNG", r.label, r.opening, r.closing, r.difference]),
    ["CNG SUMMARY", "Total Sale", d.nozzleReadings.CNG.totalSale, "Testing", d.nozzleReadings.CNG.testing, "Net Sale", d.nozzleReadings.CNG.netSale],
    [],
    ["SALES PARTICULARS", "Qty", "Amount (Rs)"],
    ["MS", d.nozzleReadings.MS.netSale, d.salesParticulars.ms],
    ["XP-95", d.nozzleReadings.XP95.netSale, d.salesParticulars.xp95],
    ["HSD", d.nozzleReadings.HSD.netSale, d.salesParticulars.hsd],
    ["CNG", d.nozzleReadings.CNG.netSale, d.salesParticulars.cng],
    ["Lubes", "", d.salesParticulars.lubes],
    ["P.U.C.", "", d.salesParticulars.puc],
    ["Last Balance", "", d.salesParticulars.lastBalance],
    ["Customers Deposit / Tyre deposit", d.salesParticulars.customersDepositTyreNote, d.salesParticulars.customersDepositTyre],
    ["GROSS TOTAL", "", d.salesParticulars.grossTotal],
    ["Credit Sales", "", d.salesParticulars.creditSales],
    ["Credit Card", "", d.salesParticulars.creditCard],
    ["Expenses", "", d.salesParticulars.expenses],
    ["Cash Deposit", "", d.salesParticulars.cashDeposit],
    ["Bal. Next S.M", "", d.salesParticulars.balNextSm],
    [],
    [
      "DIGITAL BREAKDOWN",
      "PAYTM", d.digitalPayments.paytm,
      "PAYTM CARD", d.digitalPayments.paytmCard,
      "AGS", d.digitalPayments.ags,
      "PINELABS", d.digitalPayments.pinelabs,
      "XtraPower", d.digitalPayments.xtraPower,
      "OTHER", d.digitalPayments.other,
      "TOTAL", d.digitalPayments.total,
    ],
  ];
  return rows.map((row) => row.map(escapeCsvCell).join(",")).join("\n");
}

export async function exportDailySheetCsv(
  ctx: AuthContext,
  dateStr?: string,
): Promise<{ filename: string; csv: string }> {
  const payload = await getDailySheet(ctx, dateStr);
  return {
    filename: `daily-sheet-${payload.header.date}.csv`,
    csv: dailySheetPayloadToCsv(payload),
  };
}

