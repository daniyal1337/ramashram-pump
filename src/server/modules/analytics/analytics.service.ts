import "server-only";

import { Prisma, type FuelType } from "@/generated/prisma/client";
import { netSale, saleValue } from "@/lib/domain/calc";
import { getDb } from "@/server/db";
import { assertPermission, type AuthContext } from "@/server/modules/auth/rbac";
import type {
  AnalyticsFuelFilter,
  AnalyticsOverviewQuery,
  AnalyticsRange,
} from "@/server/modules/analytics/analytics.schema";

const RANGE_DAYS: Readonly<Record<AnalyticsRange, number>> = {
  "7d": 7,
  "30d": 30,
  "60d": 60,
};

const LIQUID_FUELS: readonly ("MS" | "XP95" | "HSD")[] = ["MS", "XP95", "HSD"];

const FUEL_LABELS: Readonly<Record<"MS" | "XP95" | "HSD", string>> = {
  MS: "MS Petrol",
  XP95: "XP95 Petrol",
  HSD: "HSD Diesel",
};

const SHIFT_LABELS: Readonly<Record<1 | 2 | 3, string>> = {
  1: "Shift 1 (06:00–14:00)",
  2: "Shift 2 (14:00–22:00)",
  3: "Shift 3 (22:00–06:00)",
};

const MONTH_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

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

export function formatShortDate(dateStr: string): string {
  const parts = dateStr.split("-");
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const month = MONTH_SHORT[monthIdx] ?? parts[1];
  return `${day} ${month}`;
}

export function computeSharePercent(part: number, total: number): number {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0) return 0;
  return round2((part / total) * 100);
}

export function getInitials(name: string): string {
  const tokens = name
    .trim()
    .split(/\s+/)
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return "??";
  const first = tokens[0] ?? "";
  const last = tokens[tokens.length - 1] ?? "";
  if (tokens.length === 1) return first.slice(0, 2).toUpperCase();
  return `${first[0] ?? ""}${last[0] ?? ""}`.toUpperCase();
}

export function computePeriodBounds(
  range: AnalyticsRange,
  endDate: string,
): { startDate: string; endDate: string; dayCount: number; dates: string[] } {
  const dayCount = RANGE_DAYS[range];
  const end = parseDateOnly(endDate);
  const start = new Date(end.getTime());
  start.setUTCDate(start.getUTCDate() - (dayCount - 1));

  const dates: string[] = [];
  for (let i = 0; i < dayCount; i += 1) {
    const d = new Date(start.getTime());
    d.setUTCDate(d.getUTCDate() + i);
    dates.push(formatDateOnly(d));
  }

  return {
    startDate: formatDateOnly(start),
    endDate: formatDateOnly(end),
    dayCount,
    dates,
  };
}

export interface AnalyticsOverviewPayload {
  period: {
    range: AnalyticsRange;
    fuel: AnalyticsFuelFilter;
    startDate: string;
    endDate: string;
    dayCount: number;
  };
  kpis: {
    periodRevenue: number;
    fuelVolumeLitres: number;
    averageDailySale: number;
    bestSalesDay: { date: string; amount: number } | null;
  };
  revenueTrend: {
    date: string;
    label: string;
    amount: number;
    volumeLitres: number;
  }[];
  paymentMix: {
    cash: { amount: number; sharePercent: number };
    upi: { amount: number; sharePercent: number };
    card: { amount: number; sharePercent: number };
    credit: { amount: number; sharePercent: number };
    total: number;
  };
  fuelVolumeMix: {
    fuelType: "MS" | "XP95" | "HSD";
    label: string;
    volumeLitres: number;
    revenue: number;
    sharePercent: number;
  }[];
  shiftRevenue: {
    shiftNumber: 1 | 2 | 3;
    label: string;
    amount: number;
    sharePercent: number;
  }[];
  pumpRevenue: {
    pumpId: string;
    number: number;
    unitLabel: string;
    amount: number;
    volumeLitres: number;
  }[];
  topCaPerformance: {
    caId: string;
    name: string;
    empCode: string;
    initials: string;
    revenue: number;
    volumeLitres: number;
    shareOfTopPercent: number;
  }[];
}

export async function getAnalyticsOverview(
  ctx: AuthContext,
  query: AnalyticsOverviewQuery,
): Promise<AnalyticsOverviewPayload> {
  assertPermission(ctx, "analytics:read");

  const db = getDb();

  let resolvedEndDate = query.endDate;
  if (!resolvedEndDate) {
    const latestShift = await db.shiftInstance.findFirst({
      where: { stationId: ctx.stationId },
      orderBy: { businessDate: "desc" },
      select: { businessDate: true },
    });
    resolvedEndDate = latestShift
      ? formatDateOnly(latestShift.businessDate)
      : formatDateOnly(new Date());
  }

  const { startDate, endDate, dayCount, dates } = computePeriodBounds(
    query.range,
    resolvedEndDate,
  );
  const start = parseDateOnly(startDate);
  const end = parseDateOnly(endDate);

  const [shifts, pumps, digitalPayments, creditSales, confirmedDeposits] =
    await Promise.all([
      db.shiftInstance.findMany({
        where: {
          stationId: ctx.stationId,
          businessDate: { gte: start, lte: end },
        },
        select: {
          businessDate: true,
          shiftNumber: true,
          readings: {
            select: {
              openingMeter: true,
              closingMeter: true,
              testingQty: true,
              rate: true,
              nozzle: {
                select: {
                  fuelType: true,
                  pump: {
                    select: {
                      id: true,
                      number: true,
                      unitLabel: true,
                      pumpType: true,
                    },
                  },
                },
              },
              assignment: {
                select: {
                  ca: {
                    select: {
                      id: true,
                      name: true,
                      empCode: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
      db.pump.findMany({
        where: {
          stationId: ctx.stationId,
          pumpType: "LIQUID",
        },
        orderBy: { number: "asc" },
        select: {
          id: true,
          number: true,
          unitLabel: true,
        },
      }),
      db.digitalPayment.findMany({
        where: {
          stationId: ctx.stationId,
          businessDate: { gte: start, lte: end },
        },
        select: {
          channel: true,
          amount: true,
        },
      }),
      db.creditTransaction.findMany({
        where: {
          txType: "SALE",
          businessDate: { gte: start, lte: end },
          customer: { stationId: ctx.stationId },
        },
        select: {
          amount: true,
        },
      }),
      db.caDeposit.findMany({
        where: {
          status: "CONFIRMED",
          shiftInstance: {
            stationId: ctx.stationId,
            businessDate: { gte: start, lte: end },
          },
        },
        select: {
          amount: true,
        },
      }),
    ]);

  // Accumulators for fuel-filtered KPIs + revenueTrend
  const dailyFiltered = new Map<string, { amount: number; volumeLitres: number }>();
  for (const d of dates) {
    dailyFiltered.set(d, { amount: 0, volumeLitres: 0 });
  }

  // Accumulators for all-fuels breakdowns
  const fuelTotals = new Map<"MS" | "XP95" | "HSD", { volumeLitres: number; revenue: number }>();
  for (const f of LIQUID_FUELS) {
    fuelTotals.set(f, { volumeLitres: 0, revenue: 0 });
  }

  const shiftTotals = new Map<1 | 2 | 3, number>([
    [1, 0],
    [2, 0],
    [3, 0],
  ]);

  const pumpTotals = new Map<
    string,
    { pumpId: string; number: number; unitLabel: string; amount: number; volumeLitres: number }
  >();
  for (const p of pumps) {
    pumpTotals.set(p.id, {
      pumpId: p.id,
      number: p.number,
      unitLabel: p.unitLabel,
      amount: 0,
      volumeLitres: 0,
    });
  }

  const caTotals = new Map<
    string,
    { caId: string; name: string; empCode: string; revenue: number; volumeLitres: number }
  >();

  for (const shift of shifts) {
    const dateKey = formatDateOnly(shift.businessDate);
    const shiftNum = (
      shift.shiftNumber === 1 || shift.shiftNumber === 2 || shift.shiftNumber === 3
        ? shift.shiftNumber
        : 1
    ) as 1 | 2 | 3;

    for (const r of shift.readings) {
      if (r.closingMeter == null) continue;
      const fuelType = r.nozzle.fuelType as FuelType;
      const isLiquid =
        fuelType === "MS" || fuelType === "XP95" || fuelType === "HSD";
      if (!isLiquid) continue;

      const qty = netSale(
        toNumber(r.openingMeter),
        toNumber(r.closingMeter),
        toNumber(r.testingQty),
      );
      const amount = saleValue(qty, toNumber(r.rate));

      // 1) All-fuels breakdowns
      const fuelAcc = fuelTotals.get(fuelType);
      if (fuelAcc) {
        fuelAcc.volumeLitres += qty;
        fuelAcc.revenue += amount;
      }

      shiftTotals.set(shiftNum, (shiftTotals.get(shiftNum) ?? 0) + amount);

      const pump = r.nozzle.pump;
      if (pump.pumpType === "LIQUID") {
        let pAcc = pumpTotals.get(pump.id);
        if (!pAcc) {
          pAcc = {
            pumpId: pump.id,
            number: pump.number,
            unitLabel: pump.unitLabel,
            amount: 0,
            volumeLitres: 0,
          };
          pumpTotals.set(pump.id, pAcc);
        }
        pAcc.amount += amount;
        pAcc.volumeLitres += qty;
      }

      const ca = r.assignment?.ca;
      if (ca) {
        let cAcc = caTotals.get(ca.id);
        if (!cAcc) {
          cAcc = {
            caId: ca.id,
            name: ca.name,
            empCode: ca.empCode,
            revenue: 0,
            volumeLitres: 0,
          };
          caTotals.set(ca.id, cAcc);
        }
        cAcc.revenue += amount;
        cAcc.volumeLitres += qty;
      }

      // 2) Fuel-filtered KPIs & revenueTrend
      if (query.fuel === "ALL" || query.fuel === fuelType) {
        const dayAcc = dailyFiltered.get(dateKey);
        if (dayAcc) {
          dayAcc.amount += amount;
          dayAcc.volumeLitres += qty;
        }
      }
    }
  }

  // Build revenueTrend & KPIs
  let periodRevenue = 0;
  let fuelVolumeLitres = 0;
  let bestSalesDay: { date: string; amount: number } | null = null;

  const revenueTrend = dates.map((date) => {
    const acc = dailyFiltered.get(date) ?? { amount: 0, volumeLitres: 0 };
    const amount = round2(acc.amount);
    const volumeLitres = round2(acc.volumeLitres);
    periodRevenue += acc.amount;
    fuelVolumeLitres += acc.volumeLitres;
    if (amount > 0 && (!bestSalesDay || amount > bestSalesDay.amount)) {
      bestSalesDay = { date, amount };
    }
    return {
      date,
      label: formatShortDate(date),
      amount,
      volumeLitres,
    };
  });

  periodRevenue = round2(periodRevenue);
  fuelVolumeLitres = round2(fuelVolumeLitres);
  const averageDailySale = round2(periodRevenue / dayCount);

  // Payment mix (always all-fuels)
  let cashAmount = 0;
  for (const dep of confirmedDeposits) {
    cashAmount += toNumber(dep.amount);
  }
  let upiAmount = 0;
  let cardAmount = 0;
  for (const dp of digitalPayments) {
    const amt = toNumber(dp.amount);
    if (dp.channel === "ICICI_PINELABS") {
      cardAmount += amt;
    } else {
      upiAmount += amt;
    }
  }
  let creditAmount = 0;
  for (const ct of creditSales) {
    creditAmount += toNumber(ct.amount);
  }

  cashAmount = round2(cashAmount);
  upiAmount = round2(upiAmount);
  cardAmount = round2(cardAmount);
  creditAmount = round2(creditAmount);
  const paymentTotal = round2(cashAmount + upiAmount + cardAmount + creditAmount);

  // Fuel volume mix (always all-fuels)
  const totalFuelVolume = Array.from(fuelTotals.values()).reduce(
    (sum, v) => sum + v.volumeLitres,
    0,
  );
  const fuelVolumeMix = LIQUID_FUELS.map((fuelType) => {
    const acc = fuelTotals.get(fuelType) ?? { volumeLitres: 0, revenue: 0 };
    return {
      fuelType,
      label: FUEL_LABELS[fuelType],
      volumeLitres: round2(acc.volumeLitres),
      revenue: round2(acc.revenue),
      sharePercent: computeSharePercent(acc.volumeLitres, totalFuelVolume),
    };
  });

  // Shift revenue (always all-fuels)
  const totalShiftRevenue =
    (shiftTotals.get(1) ?? 0) +
    (shiftTotals.get(2) ?? 0) +
    (shiftTotals.get(3) ?? 0);
  const shiftRevenue = ([1, 2, 3] as const).map((shiftNumber) => {
    const amount = round2(shiftTotals.get(shiftNumber) ?? 0);
    return {
      shiftNumber,
      label: SHIFT_LABELS[shiftNumber],
      amount,
      sharePercent: computeSharePercent(amount, totalShiftRevenue),
    };
  });

  // Pump revenue (always all-fuels, P1..P6)
  const pumpRevenue = Array.from(pumpTotals.values())
    .sort((a, b) => a.number - b.number)
    .map((p) => ({
      pumpId: p.pumpId,
      number: p.number,
      unitLabel: p.unitLabel,
      amount: round2(p.amount),
      volumeLitres: round2(p.volumeLitres),
    }));

  // Top 8 CA performance (always all-fuels)
  const sortedCas = Array.from(caTotals.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 8);
  const topCaRevenue = sortedCas[0]?.revenue ?? 0;
  const topCaPerformance = sortedCas.map((ca) => ({
    caId: ca.caId,
    name: ca.name,
    empCode: ca.empCode,
    initials: getInitials(ca.name),
    revenue: round2(ca.revenue),
    volumeLitres: round2(ca.volumeLitres),
    shareOfTopPercent: computeSharePercent(ca.revenue, topCaRevenue),
  }));

  return {
    period: {
      range: query.range,
      fuel: query.fuel,
      startDate,
      endDate,
      dayCount,
    },
    kpis: {
      periodRevenue,
      fuelVolumeLitres,
      averageDailySale,
      bestSalesDay,
    },
    revenueTrend,
    paymentMix: {
      cash: {
        amount: cashAmount,
        sharePercent: computeSharePercent(cashAmount, paymentTotal),
      },
      upi: {
        amount: upiAmount,
        sharePercent: computeSharePercent(upiAmount, paymentTotal),
      },
      card: {
        amount: cardAmount,
        sharePercent: computeSharePercent(cardAmount, paymentTotal),
      },
      credit: {
        amount: creditAmount,
        sharePercent: computeSharePercent(creditAmount, paymentTotal),
      },
      total: paymentTotal,
    },
    fuelVolumeMix,
    shiftRevenue,
    pumpRevenue,
    topCaPerformance,
  };
}

