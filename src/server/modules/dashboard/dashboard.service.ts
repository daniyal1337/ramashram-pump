import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { netSale, saleValue } from "@/lib/domain/calc";
import { getDb } from "@/server/db";
import {
  assertPermission,
  hasPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import type {
  DashboardNotificationsQuery,
  DashboardOverviewQuery,
  DashboardRange,
  DashboardSeries,
} from "@/server/modules/dashboard/dashboard.schema";

const SHIFT_LABELS: Readonly<Record<number, string>> = {
  1: "Shift 1 (06:00–14:00)",
  2: "Shift 2 (14:00–22:00)",
  3: "Shift 3 (22:00–06:00)",
};

const LIQUID_FUELS = ["MS", "XP95", "HSD"] as const;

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

export function resolveChartWindow(
  range: DashboardRange,
  businessDate: string,
  from?: string,
  to?: string,
): { startDate: string; endDate: string; dates: string[] } {
  let startDate = businessDate;
  let endDate = businessDate;

  if (range === "today") {
    startDate = businessDate;
    endDate = businessDate;
  } else if (range === "7d") {
    const end = parseDateOnly(businessDate);
    const start = new Date(end.getTime());
    start.setUTCDate(start.getUTCDate() - 6);
    startDate = formatDateOnly(start);
    endDate = businessDate;
  } else if (range === "30d") {
    const end = parseDateOnly(businessDate);
    const start = new Date(end.getTime());
    start.setUTCDate(start.getUTCDate() - 29);
    startDate = formatDateOnly(start);
    endDate = businessDate;
  } else if (range === "custom" && from && to) {
    startDate = from;
    endDate = to;
  }

  const dates: string[] = [];
  const cursor = parseDateOnly(startDate);
  const endObj = parseDateOnly(endDate);
  while (cursor <= endObj && dates.length < 366) {
    dates.push(formatDateOnly(cursor));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return { startDate, endDate, dates };
}

export function computeTankStatus(
  bookStockLitres: number,
  capacityLitres: number,
  minAlertLitres: number,
): "OK" | "LOW" | "CRITICAL" {
  const pct = capacityLitres > 0 ? (bookStockLitres / capacityLitres) * 100 : 0;
  if (pct <= 15 || bookStockLitres <= minAlertLitres * 0.5) {
    return "CRITICAL";
  }
  if (bookStockLitres <= minAlertLitres || pct <= 25) {
    return "LOW";
  }
  return "OK";
}

export interface DashboardAlert {
  type:
    | "LOW_TANK"
    | "PENDING_DEPOSIT"
    | "UNCONFIRMED_METER"
    | "CREDIT_OVER_LIMIT"
    | "UPCOMING_REMINDER"
    | "MAINTENANCE_PUMP";
  severity: "HIGH" | "MEDIUM" | "LOW";
  title: string;
  subtitle: string;
  href: string;
}

export interface DashboardActivityItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  occurredAt: string;
  href: string;
}

export interface DashboardOverviewPayload {
  scope: "ALL" | "SELF";
  station: {
    name: string;
    businessDate: string;
    status: string;
    activeShiftNumber: number;
    activeShiftLabel: string;
  };
  startYourDay: {
    completedCount: number;
    totalCount: number;
    steps: {
      key: "confirm_prices" | "opening_dip" | "assign_cas" | "opening_cash";
      status: "LOCKED" | "TODO" | "DONE";
      title: string;
      details: Record<string, unknown>;
    }[];
  } | null;
  kpis: {
    todayTotalSalesAmount: number;
    msRate: number;
    hsdRate: number;
    todayFuelSalesLitres: number;
    msLitres: number;
    hsdLitres: number;
    xp95Litres: number;
    totalFuelStockLitres: number | null;
    totalCapacityLitres: number | null;
    overallFillPercent: number | null;
    cashAvailableExpected: number | null;
    pendingDepositsCount: number;
    creditOutstandingAmount: number | null;
    creditAccountsCount: number | null;
    todayExpensesAmount: number | null;
    todayExpensesCount: number | null;
    activeCasToday: number;
    runningShiftNumber: number;
    activePumpsCount: number;
    totalPumpsCount: number;
    maintenancePumpsCount: number;
  };
  chart: {
    range: DashboardRange;
    series: DashboardSeries;
    startDate: string;
    endDate: string;
    points: Record<string, unknown>[];
  };
  tanks: {
    id: string;
    code: string;
    name: string;
    fuelType: "MS" | "XP95" | "HSD";
    status: "OK" | "LOW" | "CRITICAL";
    bookStockLitres: number;
    capacityLitres: number;
    fillPercent: number;
    freeSpaceLitres: number;
    estDaysRemaining: number | null;
  }[];
  alerts: DashboardAlert[];
  recentActivity: DashboardActivityItem[];
  selfSummary?: {
    employeeId: string;
    myAssignmentsCount: number;
    mySalesAmount: number;
    mySalesLitres: number;
    myDepositsTotal: number;
    myPendingDepositsCount: number;
  };
}

export interface DashboardNotificationsPayload {
  unreadCount: number;
  items: DashboardAlert[];
  recentActivity: DashboardActivityItem[];
}

function assertDashboardRead(ctx: AuthContext): "ALL" | "SELF" {
  if (hasPermission(ctx.role, "dashboard:read_all")) {
    return "ALL";
  }
  if (hasPermission(ctx.role, "dashboard:read_self")) {
    return "SELF";
  }
  assertPermission(ctx, "dashboard:read_all");
  return "ALL";
}

function buildFuelRateMap(
  prices: { fuelType: string; ratePerUnit: Prisma.Decimal; effectiveFrom: Date }[],
  asOfEnd: Date,
): Record<string, number> {
  const map: Record<string, number> = {};
  const sorted = [...prices]
    .filter((p) => p.effectiveFrom <= asOfEnd)
    .sort((a, b) => b.effectiveFrom.getTime() - a.effectiveFrom.getTime());
  for (const p of sorted) {
    if (map[p.fuelType] === undefined) {
      map[p.fuelType] = toNumber(p.ratePerUnit);
    }
  }
  return map;
}

export async function getDashboardOverview(
  ctx: AuthContext,
  query: DashboardOverviewQuery,
): Promise<DashboardOverviewPayload> {
  const scope = assertDashboardRead(ctx);
  const db = getDb();

  const station = await db.station.findUnique({
    where: { id: ctx.stationId },
    select: { id: true, name: true },
  });

  let businessDateStr = query.businessDate;
  if (!businessDateStr) {
    const latestShift = await db.shiftInstance.findFirst({
      where: { stationId: ctx.stationId },
      orderBy: { businessDate: "desc" },
      select: { businessDate: true },
    });
    businessDateStr = latestShift
      ? formatDateOnly(latestShift.businessDate)
      : formatDateOnly(new Date());
  }

  const businessDate = parseDateOnly(businessDateStr);
  const dayStart = businessDate;
  const dayEnd = new Date(businessDate.getTime() + 24 * 60 * 60 * 1000 - 1);
  const prevDayEnd = new Date(businessDate.getTime() - 1);

  const chartWindow = resolveChartWindow(
    query.range,
    businessDateStr,
    query.from,
    query.to,
  );
  const chartStart = parseDateOnly(chartWindow.startDate);
  const chartEnd = parseDateOnly(chartWindow.endDate);

  // CA self-scoped view: never expose full station financials, cash drawer, credit totals, or expenses
  if (scope === "SELF") {
    const caId = ctx.employeeId;
    const [todayShifts, fuelPrices, pumps] = await Promise.all([
      db.shiftInstance.findMany({
        where: { stationId: ctx.stationId, businessDate },
        include: {
          assignments: caId
            ? {
                where: { caId },
                include: {
                  pump: { select: { number: true, unitLabel: true } },
                  nozzle: { select: { displayCode: true, fuelType: true } },
                },
              }
            : false,
          readings: {
            include: {
              nozzle: { select: { fuelType: true } },
              assignment: { select: { caId: true } },
            },
          },
          caDeposits: caId ? { where: { caId } } : false,
        },
        orderBy: { shiftNumber: "asc" },
      }),
      db.fuelPrice.findMany({
        where: { stationId: ctx.stationId, effectiveFrom: { lte: dayEnd } },
        orderBy: { effectiveFrom: "desc" },
      }),
      db.pump.findMany({
        where: { stationId: ctx.stationId },
        select: { id: true, status: true },
      }),
    ]);

    const currentRates = buildFuelRateMap(fuelPrices, dayEnd);
    const activeShift =
      (query.shiftNumber
        ? todayShifts.find((s) => s.shiftNumber === query.shiftNumber)
        : undefined) ??
      todayShifts.find((s) => s.status === "OPEN") ??
      todayShifts[todayShifts.length - 1];
    const activeShiftNumber = activeShift?.shiftNumber ?? query.shiftNumber ?? 1;

    let mySalesAmount = 0;
    let mySalesLitres = 0;
    let msLitres = 0;
    let hsdLitres = 0;
    let xp95Litres = 0;
    let myAssignmentsCount = 0;
    let myDepositsTotal = 0;
    let myPendingDepositsCount = 0;
    const alerts: DashboardAlert[] = [];
    const recentActivity: DashboardActivityItem[] = [];

    for (const s of todayShifts) {
      const assignments = Array.isArray(s.assignments) ? s.assignments : [];
      myAssignmentsCount += assignments.length;

      for (const r of s.readings) {
        if (!caId || r.assignment?.caId !== caId) continue;
        if (r.closingMeter == null) {
          alerts.push({
            type: "UNCONFIRMED_METER",
            severity: "MEDIUM",
            title: "Pending meter reading",
            subtitle: `Shift ${s.shiftNumber} reading awaiting closing value`,
            href: "/sales",
          });
          continue;
        }
        const qty = netSale(
          toNumber(r.openingMeter),
          toNumber(r.closingMeter),
          toNumber(r.testingQty),
        );
        const amt = saleValue(qty, toNumber(r.rate));
        mySalesLitres += qty;
        mySalesAmount += amt;
        if (r.nozzle.fuelType === "MS") msLitres += qty;
        else if (r.nozzle.fuelType === "HSD") hsdLitres += qty;
        else if (r.nozzle.fuelType === "XP95") xp95Litres += qty;
      }

      const deposits = Array.isArray(s.caDeposits) ? s.caDeposits : [];
      for (const d of deposits) {
        myDepositsTotal += toNumber(d.amount);
        if (d.status === "PENDING") {
          myPendingDepositsCount += 1;
          alerts.push({
            type: "PENDING_DEPOSIT",
            severity: "HIGH",
            title: `Pending deposit ₹${round2(toNumber(d.amount))}`,
            subtitle: `Submitted in Shift ${s.shiftNumber}`,
            href: "/cash",
          });
        }
        recentActivity.push({
          id: `dep-${d.id}`,
          type: "CASH_DROP",
          title: `Deposit ₹${round2(toNumber(d.amount))} (${d.status})`,
          subtitle: `Shift ${s.shiftNumber} • ${d.depositType}`,
          occurredAt: d.occurredAt.toISOString(),
          href: "/cash",
        });
      }
    }

    const activePumpsCount = pumps.filter((p) => p.status === "ACTIVE").length;
    const maintenancePumpsCount = pumps.filter(
      (p) => p.status === "MAINTENANCE",
    ).length;

    return {
      scope: "SELF",
      station: {
        name: station?.name ?? "Ramashram Pump",
        businessDate: businessDateStr,
        status: activeShift?.status ?? "OPEN",
        activeShiftNumber,
        activeShiftLabel:
          SHIFT_LABELS[activeShiftNumber] ?? `Shift ${activeShiftNumber}`,
      },
      startYourDay: null,
      kpis: {
        todayTotalSalesAmount: round2(mySalesAmount),
        msRate: currentRates["MS"] ?? 0,
        hsdRate: currentRates["HSD"] ?? 0,
        todayFuelSalesLitres: round2(mySalesLitres),
        msLitres: round2(msLitres),
        hsdLitres: round2(hsdLitres),
        xp95Litres: round2(xp95Litres),
        totalFuelStockLitres: null,
        totalCapacityLitres: null,
        overallFillPercent: null,
        cashAvailableExpected: null,
        pendingDepositsCount: myPendingDepositsCount,
        creditOutstandingAmount: null,
        creditAccountsCount: null,
        todayExpensesAmount: null,
        todayExpensesCount: null,
        activeCasToday: caId && myAssignmentsCount > 0 ? 1 : 0,
        runningShiftNumber: activeShiftNumber,
        activePumpsCount,
        totalPumpsCount: pumps.length,
        maintenancePumpsCount,
      },
      chart: {
        range: query.range,
        series: query.series,
        startDate: chartWindow.startDate,
        endDate: chartWindow.endDate,
        points: [],
      },
      tanks: [],
      alerts,
      recentActivity: recentActivity
        .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
        .slice(0, 20),
      selfSummary: {
        employeeId: caId ?? "",
        myAssignmentsCount,
        mySalesAmount: round2(mySalesAmount),
        mySalesLitres: round2(mySalesLitres),
        myDepositsTotal: round2(myDepositsTotal),
        myPendingDepositsCount,
      },
    };
  }

  // Full station overview (OWNER / MANAGER / CASHIER)
  const [
    fuelPrices,
    tanks,
    pumps,
    todayShifts,
    chartShifts,
    drawerEntriesToday,
    expensesToday,
    creditCustomers,
    reminders,
    deliveriesToday,
    digitalPaymentsChart,
    creditTxChart,
  ] = await Promise.all([
    db.fuelPrice.findMany({
      where: { stationId: ctx.stationId, effectiveFrom: { lte: dayEnd } },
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
        deliveries: true,
        snapshotReadings: {
          select: {
            openingMeter: true,
            closingMeter: true,
            shiftInstance: { select: { businessDate: true } },
          },
        },
      },
      orderBy: { code: "asc" },
    }),
    db.pump.findMany({
      where: { stationId: ctx.stationId },
      include: {
        nozzles: { where: { isActive: true }, select: { id: true } },
      },
      orderBy: { number: "asc" },
    }),
    db.shiftInstance.findMany({
      where: { stationId: ctx.stationId, businessDate },
      include: {
        assignments: {
          include: {
            ca: { select: { id: true, name: true, empCode: true } },
            pump: { select: { unitLabel: true } },
            nozzle: { select: { displayCode: true } },
          },
        },
        readings: {
          include: {
            nozzle: { select: { fuelType: true, displayCode: true } },
            assignment: {
              select: {
                caId: true,
                ca: { select: { name: true, empCode: true } },
              },
            },
          },
        },
        caDeposits: {
          include: {
            ca: { select: { name: true } },
          },
        },
      },
      orderBy: { shiftNumber: "asc" },
    }),
    db.shiftInstance.findMany({
      where: {
        stationId: ctx.stationId,
        businessDate: { gte: chartStart, lte: chartEnd },
      },
      include: {
        readings: {
          include: {
            nozzle: { select: { fuelType: true } },
            assignment: {
              select: {
                caId: true,
                ca: { select: { name: true } },
              },
            },
          },
        },
        caDeposits: {
          where: { status: "CONFIRMED" },
          select: { amount: true },
        },
      },
      orderBy: [{ businessDate: "asc" }, { shiftNumber: "asc" }],
    }),
    db.cashDrawerEntry.findMany({
      where: { stationId: ctx.stationId, businessDate },
      include: { createdBy: { select: { fullName: true } } },
      orderBy: { occurredAt: "desc" },
    }),
    db.expense.findMany({
      where: { stationId: ctx.stationId, businessDate },
      orderBy: { createdAt: "desc" },
    }),
    db.creditCustomer.findMany({
      where: { stationId: ctx.stationId },
      include: {
        transactions: {
          select: { id: true, txType: true, amount: true, businessDate: true, createdAt: true },
        },
      },
    }),
    db.reminder.findMany({
      where: {
        stationId: ctx.stationId,
        done: false,
        dueDate: { lte: new Date(dayEnd.getTime() + 7 * 24 * 60 * 60 * 1000) },
      },
      orderBy: { dueDate: "asc" },
      take: 10,
    }),
    db.fuelDelivery.findMany({
      where: {
        tank: { stationId: ctx.stationId },
        deliveryDate: businessDate,
      },
      include: { tank: { select: { name: true, fuelType: true } } },
      orderBy: { createdAt: "desc" },
    }),
    db.digitalPayment.findMany({
      where: {
        stationId: ctx.stationId,
        businessDate: { gte: chartStart, lte: chartEnd },
      },
      select: { channel: true, amount: true },
    }),
    db.creditTransaction.findMany({
      where: {
        customer: { stationId: ctx.stationId },
        txType: "SALE",
        businessDate: { gte: chartStart, lte: chartEnd },
      },
      select: { amount: true },
    }),
  ]);

  const currentRates = buildFuelRateMap(fuelPrices, dayEnd);
  const yesterdayRates = buildFuelRateMap(fuelPrices, prevDayEnd);
  const pricesConfirmedToday = fuelPrices.some(
    (p) => p.effectiveFrom >= dayStart && p.effectiveFrom <= dayEnd,
  );

  const activeShift =
    (query.shiftNumber
      ? todayShifts.find((s) => s.shiftNumber === query.shiftNumber)
      : undefined) ??
    todayShifts.find((s) => s.status === "OPEN") ??
    todayShifts[todayShifts.length - 1];
  const activeShiftNumber = activeShift?.shiftNumber ?? query.shiftNumber ?? 1;

  // --- Start-Your-Day Checklist ---
  const hasOpeningDipToday = tanks.some((t) => t.dips.length > 0);
  const totalNozzles = pumps.reduce((sum, p) => sum + p.nozzles.length, 0);
  const activeAssignedPairs = new Set<string>();
  const activeCasSet = new Set<string>();
  for (const s of todayShifts) {
    for (const a of s.assignments) {
      if (a.status !== "CANCELLED") {
        activeAssignedPairs.add(`${a.pumpId}:${a.nozzleId}`);
        activeCasSet.add(a.caId);
      }
    }
  }
  const openingCashEntry = drawerEntriesToday.find(
    (e) => e.entryType === "OPENING",
  );

  const step1Status = pricesConfirmedToday ? "DONE" : "TODO";
  const step2Status = !pricesConfirmedToday
    ? "LOCKED"
    : hasOpeningDipToday
      ? "DONE"
      : "TODO";
  const step3Status = activeAssignedPairs.size > 0 ? "DONE" : "TODO";
  const step4Status = openingCashEntry ? "DONE" : "TODO";

  const steps: NonNullable<DashboardOverviewPayload["startYourDay"]>["steps"] = [
    {
      key: "confirm_prices",
      status: step1Status,
      title: "Confirm Today's Fuel Prices",
      details: {
        current: {
          MS: currentRates["MS"] ?? 0,
          XP95: currentRates["XP95"] ?? 0,
          HSD: currentRates["HSD"] ?? 0,
        },
        yesterday: {
          MS: yesterdayRates["MS"] ?? 0,
          XP95: yesterdayRates["XP95"] ?? 0,
          HSD: yesterdayRates["HSD"] ?? 0,
        },
      },
    },
    {
      key: "opening_dip",
      status: step2Status,
      title: "Record Opening Tank Dip",
      details: {
        tanksWithDip: tanks.filter((t) => t.dips.length > 0).length,
        totalTanks: tanks.length,
      },
    },
    {
      key: "assign_cas",
      status: step3Status,
      title: "Assign CAs to Pumps",
      details: {
        assignedPairs: activeAssignedPairs.size,
        totalPairs: totalNozzles,
      },
    },
    {
      key: "opening_cash",
      status: step4Status,
      title: "Count Opening Drawer Cash",
      details: {
        openingCashAmount: openingCashEntry
          ? round2(toNumber(openingCashEntry.amount))
          : 0,
        countedBy: openingCashEntry?.createdBy.fullName ?? null,
        countedAt: openingCashEntry?.occurredAt.toISOString() ?? null,
      },
    },
  ];
  const completedCount = steps.filter((s) => s.status === "DONE").length;

  // --- Today's Sales KPIs (testing fuel deducted from sales ONLY) ---
  let todayTotalSalesAmount = 0;
  let todayFuelSalesLitres = 0;
  let msLitres = 0;
  let hsdLitres = 0;
  let xp95Litres = 0;
  let pendingDepositsCount = 0;
  let unconfirmedMetersCount = 0;

  for (const s of todayShifts) {
    for (const r of s.readings) {
      if (r.closingMeter == null) {
        unconfirmedMetersCount += 1;
        continue;
      }
      const qty = netSale(
        toNumber(r.openingMeter),
        toNumber(r.closingMeter),
        toNumber(r.testingQty),
      );
      const amt = saleValue(qty, toNumber(r.rate));
      todayFuelSalesLitres += qty;
      todayTotalSalesAmount += amt;
      if (r.nozzle.fuelType === "MS") msLitres += qty;
      else if (r.nozzle.fuelType === "HSD") hsdLitres += qty;
      else if (r.nozzle.fuelType === "XP95") xp95Litres += qty;
    }
    for (const d of s.caDeposits) {
      if (d.status === "PENDING") pendingDepositsCount += 1;
    }
  }

  // --- Tanks overview (testing fuel NOT deducted from tank book stock) ---
  const avgDailyOutflowByTank = new Map<string, number>();
  const chartDays = Math.max(1, chartWindow.dates.length);
  for (const t of tanks) {
    const windowOutflow = t.snapshotReadings
      .filter(
        (r) =>
          r.closingMeter != null &&
          r.shiftInstance.businessDate >= chartStart &&
          r.shiftInstance.businessDate <= chartEnd,
      )
      .reduce(
        (sum, r) =>
          sum + Math.max(0, toNumber(r.closingMeter) - toNumber(r.openingMeter)),
        0,
      );
    avgDailyOutflowByTank.set(t.id, windowOutflow / chartDays);
  }

  let totalFuelStockLitres = 0;
  let totalCapacityLitres = 0;
  const tankRows: DashboardOverviewPayload["tanks"] = [];
  const alerts: DashboardAlert[] = [];

  for (const t of tanks) {
    const delivered = t.deliveries.reduce(
      (sum, d) => sum + toNumber(d.qtyLitres),
      0,
    );
    // Gross dispensed (opening -> closing), testing is NOT subtracted from tank stock
    const dispensedGross = t.snapshotReadings.reduce((sum, r) => {
      if (r.closingMeter == null) return sum;
      return sum + Math.max(0, toNumber(r.closingMeter) - toNumber(r.openingMeter));
    }, 0);
    const capacity = toNumber(t.capacityLitres);
    const minAlert = toNumber(t.minAlertLitres);
    const bookStock = Math.max(
      0,
      round2(toNumber(t.openingStockLitres) + delivered - dispensedGross),
    );
    const fillPercent = capacity > 0 ? round2((bookStock / capacity) * 100) : 0;
    const freeSpaceLitres = Math.max(0, round2(capacity - bookStock));
    const status = computeTankStatus(bookStock, capacity, minAlert);
    const dailyRate = avgDailyOutflowByTank.get(t.id) ?? 0;
    const estDaysRemaining =
      dailyRate > 0 ? round2(bookStock / dailyRate) : null;

    totalFuelStockLitres += bookStock;
    totalCapacityLitres += capacity;

    tankRows.push({
      id: t.id,
      code: t.code,
      name: t.name,
      fuelType: t.fuelType,
      status,
      bookStockLitres: bookStock,
      capacityLitres: capacity,
      fillPercent,
      freeSpaceLitres,
      estDaysRemaining,
    });

    if (status === "CRITICAL" || status === "LOW") {
      alerts.push({
        type: "LOW_TANK",
        severity: status === "CRITICAL" ? "HIGH" : "MEDIUM",
        title: `${t.name} is ${status.toLowerCase()}`,
        subtitle: `${bookStock} L left (${fillPercent}% fill)`,
        href: "/stock",
      });
    }
  }

  const overallFillPercent =
    totalCapacityLitres > 0
      ? round2((totalFuelStockLitres / totalCapacityLitres) * 100)
      : 0;

  // --- Cash drawer expected ---
  let cashAvailableExpected = 0;
  for (const e of drawerEntriesToday) {
    const amt = toNumber(e.amount);
    if (
      e.entryType === "OPENING" ||
      e.entryType === "CA_CASH" ||
      e.entryType === "CASH_ADDED" ||
      e.entryType === "CREDIT_CASH_PAYMENT" ||
      e.entryType === "TRANSFER_IN"
    ) {
      cashAvailableExpected += amt;
    } else if (
      e.entryType === "WITHDRAWN" ||
      e.entryType === "BANK_DEPOSIT" ||
      e.entryType === "CASH_EXPENSE" ||
      e.entryType === "TRANSFER_OUT"
    ) {
      cashAvailableExpected -= amt;
    }
  }

  // --- Credit outstanding ---
  let creditOutstandingAmount = 0;
  let creditAccountsCount = 0;
  for (const c of creditCustomers) {
    let bal = toNumber(c.openingBalance);
    for (const tx of c.transactions) {
      if (tx.txType === "SALE") bal += toNumber(tx.amount);
      else if (tx.txType === "PAYMENT") bal -= toNumber(tx.amount);
    }
    if (bal > 0) {
      creditOutstandingAmount += bal;
      creditAccountsCount += 1;
    }
    const limit = toNumber(c.creditLimit);
    if (limit > 0 && bal > limit) {
      alerts.push({
        type: "CREDIT_OVER_LIMIT",
        severity: "HIGH",
        title: `${c.businessName} over credit limit`,
        subtitle: `Balance ₹${round2(bal)} exceeds limit ₹${round2(limit)}`,
        href: "/credit",
      });
    }
  }

  // --- Expenses today ---
  const todayExpensesAmount = expensesToday.reduce(
    (sum, e) => sum + toNumber(e.amount),
    0,
  );

  // --- Pump counts & alerts ---
  const activePumpsCount = pumps.filter((p) => p.status === "ACTIVE").length;
  const maintenancePumps = pumps.filter((p) => p.status === "MAINTENANCE");
  for (const p of maintenancePumps) {
    alerts.push({
      type: "MAINTENANCE_PUMP",
      severity: "MEDIUM",
      title: `${p.unitLabel} under maintenance`,
      subtitle: "Pump is currently offline for forecourt assignments",
      href: "/pumps",
    });
  }

  if (pendingDepositsCount > 0) {
    alerts.push({
      type: "PENDING_DEPOSIT",
      severity: "HIGH",
      title: `${pendingDepositsCount} pending CA deposit${pendingDepositsCount > 1 ? "s" : ""}`,
      subtitle: "Awaiting cashier confirmation",
      href: "/cash",
    });
  }
  if (unconfirmedMetersCount > 0) {
    alerts.push({
      type: "UNCONFIRMED_METER",
      severity: "MEDIUM",
      title: `${unconfirmedMetersCount} unconfirmed meter reading${unconfirmedMetersCount > 1 ? "s" : ""}`,
      subtitle: "Closing meter reading not yet submitted",
      href: "/sales",
    });
  }
  for (const rem of reminders) {
    alerts.push({
      type: "UPCOMING_REMINDER",
      severity: rem.priority,
      title: rem.title,
      subtitle: `Due ${formatDateOnly(rem.dueDate)}${rem.dueTime ? ` at ${rem.dueTime}` : ""}`,
      href: "/reminders",
    });
  }

  // --- Chart Series ---
  const chartPoints = buildChartPoints(
    query.series,
    chartWindow.dates,
    chartShifts,
    digitalPaymentsChart,
    creditTxChart,
  );

  // --- Recent Activity ---
  const recentActivity: DashboardActivityItem[] = [];
  for (const del of deliveriesToday) {
    recentActivity.push({
      id: `del-${del.id}`,
      type: "DELIVERY",
      title: `Delivery: ${toNumber(del.qtyLitres)} L to ${del.tank.name}`,
      subtitle: `Tanker ${del.tankerNo} • Inv ${del.invoiceNo}`,
      occurredAt: del.createdAt.toISOString(),
      href: "/stock",
    });
  }
  for (const s of todayShifts) {
    for (const a of s.assignments) {
      recentActivity.push({
        id: `asg-${a.id}`,
        type: "ASSIGNMENT",
        title: `${a.ca.name} assigned to ${a.pump.unitLabel} ${a.nozzle.displayCode}`,
        subtitle: `Shift ${s.shiftNumber} • ${a.status}`,
        occurredAt: a.createdAt.toISOString(),
        href: "/assignments",
      });
    }
    for (const d of s.caDeposits) {
      recentActivity.push({
        id: `dep-${d.id}`,
        type: "CASH_DROP",
        title: `${d.ca.name} deposit ₹${round2(toNumber(d.amount))}`,
        subtitle: `Shift ${s.shiftNumber} • ${d.status}`,
        occurredAt: d.occurredAt.toISOString(),
        href: "/cash",
      });
    }
    if (s.status === "CLOSED" && s.closedAt) {
      recentActivity.push({
        id: `shift-${s.id}`,
        type: "SHIFT_CLOSE",
        title: `Shift ${s.shiftNumber} closed`,
        subtitle: `${s.shiftCode} finalized`,
        occurredAt: s.closedAt.toISOString(),
        href: "/sales",
      });
    }
  }
  for (const e of expensesToday) {
    recentActivity.push({
      id: `exp-${e.id}`,
      type: "EXPENSE",
      title: `Expense: ${e.description} (₹${round2(toNumber(e.amount))})`,
      subtitle: `${e.category} • ${e.method}`,
      occurredAt: e.createdAt.toISOString(),
      href: "/expenses",
    });
  }
  for (const dr of drawerEntriesToday) {
    if (dr.entryType === "BANK_DEPOSIT") {
      recentActivity.push({
        id: `bank-${dr.id}`,
        type: "BANK_DEPOSIT",
        title: `Bank deposit ₹${round2(toNumber(dr.amount))}`,
        subtitle: `By ${dr.createdBy.fullName}`,
        occurredAt: dr.occurredAt.toISOString(),
        href: "/cash",
      });
    }
  }
  recentActivity.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

  const severityOrder: Readonly<Record<DashboardAlert["severity"], number>> = {
    HIGH: 0,
    MEDIUM: 1,
    LOW: 2,
  };
  alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);

  return {
    scope: "ALL",
    station: {
      name: station?.name ?? "Ramashram Pump",
      businessDate: businessDateStr,
      status: activeShift?.status ?? "OPEN",
      activeShiftNumber,
      activeShiftLabel:
        SHIFT_LABELS[activeShiftNumber] ?? `Shift ${activeShiftNumber}`,
    },
    startYourDay: {
      completedCount,
      totalCount: steps.length,
      steps,
    },
    kpis: {
      todayTotalSalesAmount: round2(todayTotalSalesAmount),
      msRate: currentRates["MS"] ?? 0,
      hsdRate: currentRates["HSD"] ?? 0,
      todayFuelSalesLitres: round2(todayFuelSalesLitres),
      msLitres: round2(msLitres),
      hsdLitres: round2(hsdLitres),
      xp95Litres: round2(xp95Litres),
      totalFuelStockLitres: round2(totalFuelStockLitres),
      totalCapacityLitres: round2(totalCapacityLitres),
      overallFillPercent,
      cashAvailableExpected: round2(cashAvailableExpected),
      pendingDepositsCount,
      creditOutstandingAmount: round2(creditOutstandingAmount),
      creditAccountsCount,
      todayExpensesAmount: round2(todayExpensesAmount),
      todayExpensesCount: expensesToday.length,
      activeCasToday: activeCasSet.size,
      runningShiftNumber: activeShiftNumber,
      activePumpsCount,
      totalPumpsCount: pumps.length,
      maintenancePumpsCount: maintenancePumps.length,
    },
    chart: {
      range: query.range,
      series: query.series,
      startDate: chartWindow.startDate,
      endDate: chartWindow.endDate,
      points: chartPoints,
    },
    tanks: tankRows,
    alerts,
    recentActivity: recentActivity.slice(0, 25),
  };
}

function buildChartPoints(
  series: DashboardSeries,
  dates: string[],
  shifts: {
    businessDate: Date;
    shiftNumber: number;
    readings: {
      openingMeter: Prisma.Decimal;
      closingMeter: Prisma.Decimal | null;
      testingQty: Prisma.Decimal;
      rate: Prisma.Decimal;
      nozzle: { fuelType: string };
      assignment: { caId: string; ca: { name: string } } | null;
    }[];
    caDeposits: { amount: Prisma.Decimal }[];
  }[],
  digitalPayments: { channel: string; amount: Prisma.Decimal }[],
  creditSales: { amount: Prisma.Decimal }[],
): Record<string, unknown>[] {
  if (series === "sales_trend") {
    const byDate = new Map<string, { amount: number; litres: number }>();
    for (const d of dates) byDate.set(d, { amount: 0, litres: 0 });
    for (const s of shifts) {
      const key = formatDateOnly(s.businessDate);
      const bucket = byDate.get(key) ?? { amount: 0, litres: 0 };
      for (const r of s.readings) {
        if (r.closingMeter == null) continue;
        const qty = netSale(
          toNumber(r.openingMeter),
          toNumber(r.closingMeter),
          toNumber(r.testingQty),
        );
        bucket.litres += qty;
        bucket.amount += saleValue(qty, toNumber(r.rate));
      }
      byDate.set(key, bucket);
    }
    return dates.map((d) => {
      const b = byDate.get(d) ?? { amount: 0, litres: 0 };
      return {
        date: d,
        label: formatShortDate(d),
        amount: round2(b.amount),
        litres: round2(b.litres),
      };
    });
  }

  if (series === "fuel_split") {
    const byFuel: Record<string, { amount: number; litres: number }> = {};
    for (const f of LIQUID_FUELS) byFuel[f] = { amount: 0, litres: 0 };
    for (const s of shifts) {
      for (const r of s.readings) {
        if (r.closingMeter == null) continue;
        const f = r.nozzle.fuelType;
        const qty = netSale(
          toNumber(r.openingMeter),
          toNumber(r.closingMeter),
          toNumber(r.testingQty),
        );
        const entry = byFuel[f] ?? { amount: 0, litres: 0 };
        entry.litres += qty;
        entry.amount += saleValue(qty, toNumber(r.rate));
        byFuel[f] = entry;
      }
    }
    return Object.entries(byFuel).map(([fuelType, val]) => ({
      fuelType,
      amount: round2(val.amount),
      litres: round2(val.litres),
    }));
  }

  if (series === "shift_wise") {
    const byShift: Record<number, { amount: number; litres: number }> = {
      1: { amount: 0, litres: 0 },
      2: { amount: 0, litres: 0 },
      3: { amount: 0, litres: 0 },
    };
    for (const s of shifts) {
      const entry = byShift[s.shiftNumber] ?? { amount: 0, litres: 0 };
      for (const r of s.readings) {
        if (r.closingMeter == null) continue;
        const qty = netSale(
          toNumber(r.openingMeter),
          toNumber(r.closingMeter),
          toNumber(r.testingQty),
        );
        entry.litres += qty;
        entry.amount += saleValue(qty, toNumber(r.rate));
      }
      byShift[s.shiftNumber] = entry;
    }
    return [1, 2, 3].map((shiftNumber) => ({
      shiftNumber,
      label: SHIFT_LABELS[shiftNumber] ?? `Shift ${shiftNumber}`,
      amount: round2(byShift[shiftNumber]?.amount ?? 0),
      litres: round2(byShift[shiftNumber]?.litres ?? 0),
    }));
  }

  if (series === "ca_performance") {
    const byCa = new Map<string, { name: string; amount: number; litres: number }>();
    for (const s of shifts) {
      for (const r of s.readings) {
        if (r.closingMeter == null || !r.assignment) continue;
        const id = r.assignment.caId;
        const entry = byCa.get(id) ?? {
          name: r.assignment.ca.name,
          amount: 0,
          litres: 0,
        };
        const qty = netSale(
          toNumber(r.openingMeter),
          toNumber(r.closingMeter),
          toNumber(r.testingQty),
        );
        entry.litres += qty;
        entry.amount += saleValue(qty, toNumber(r.rate));
        byCa.set(id, entry);
      }
    }
    return Array.from(byCa.entries())
      .map(([caId, val]) => ({
        caId,
        name: val.name,
        amount: round2(val.amount),
        litres: round2(val.litres),
      }))
      .sort((a, b) => b.amount - a.amount);
  }

  // payment_split
  let cash = 0;
  for (const s of shifts) {
    for (const d of s.caDeposits) {
      cash += toNumber(d.amount);
    }
  }
  let upi = 0;
  let card = 0;
  for (const dp of digitalPayments) {
    const amt = toNumber(dp.amount);
    if (dp.channel === "PAYTM") upi += amt;
    else card += amt;
  }
  const credit = creditSales.reduce((sum, tx) => sum + toNumber(tx.amount), 0);
  return [
    { method: "CASH", label: "Cash", amount: round2(cash) },
    { method: "UPI", label: "UPI / Paytm", amount: round2(upi) },
    { method: "CARD", label: "Card / Fleet", amount: round2(card) },
    { method: "CREDIT", label: "Credit / Udhar", amount: round2(credit) },
  ];
}

export async function getDashboardNotifications(
  ctx: AuthContext,
  query: DashboardNotificationsQuery,
): Promise<DashboardNotificationsPayload> {
  const overview = await getDashboardOverview(ctx, {
    businessDate: query.businessDate,
    range: "today",
    series: "sales_trend",
  });
  return {
    unreadCount: overview.alerts.length,
    items: overview.alerts.slice(0, query.limit),
    recentActivity: overview.recentActivity.slice(0, query.limit),
  };
}

