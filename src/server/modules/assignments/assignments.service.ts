import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  hasPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import {
  fillPercent,
  handoverNozzleCalc,
} from "@/lib/domain/calc";
import {
  computeTankBookStock,
  sumNetSoldFromReadings,
} from "@/server/modules/stock/stock.service";
import type {
  AssignPairInput,
  AssignmentsOverviewQueryInput,
  CashDenominationBreakdown,
  CashDropsQueryInput,
  CreateCashDropInput,
  CreateHandoverInput,
} from "./assignments.schema";

function toNumber(val: Prisma.Decimal | number | null | undefined): number {
  if (val == null) return 0;
  return Number(val);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatTimeHm(d: Date): string {
  const h = String(d.getUTCHours()).padStart(2, "0");
  const m = String(d.getUTCMinutes()).padStart(2, "0");
  return `${h}:${m}`;
}

function formatTimeRange(startAt: Date, endAt: Date): string {
  return `${formatTimeHm(startAt)} - ${formatTimeHm(endAt)}`;
}

const DEFAULT_SHIFT_WINDOWS: Record<number, { start: string; end: string; overnight?: boolean }> = {
  1: { start: "06:00", end: "14:00" },
  2: { start: "14:00", end: "22:00" },
  3: { start: "22:00", end: "06:00", overnight: true },
};

export function resolveShiftWindow(
  businessDate: string,
  shiftNumber: number,
  startAt?: string,
  endAt?: string,
  startTime?: string,
  endTime?: string,
): { start: Date; end: Date } {
  if (startAt && endAt) {
    const start = new Date(startAt);
    const end = new Date(endAt);
    if (end <= start) {
      throw new ValidationError("endAt must be after startAt.");
    }
    return { start, end };
  }

  const def = DEFAULT_SHIFT_WINDOWS[shiftNumber] ?? { start: "06:00", end: "14:00" };
  const sTime = startTime ?? def.start;
  const eTime = endTime ?? def.end;

  const start = new Date(`${businessDate}T${sTime}:00.000Z`);
  let end = new Date(`${businessDate}T${eTime}:00.000Z`);
  if (end <= start || (def.overnight && !startTime && !endTime)) {
    end = new Date(end.getTime() + 24 * 60 * 60 * 1000);
  }
  return { start, end };
}

const DENOM_VALUES: ReadonlyArray<readonly [keyof CashDenominationBreakdown, number]> = [
  ["500", 500],
  ["200", 200],
  ["100", 100],
  ["50", 50],
  ["20", 20],
  ["10", 10],
  ["5c", 5],
  ["2c", 2],
  ["1c", 1],
];

export function computeCashDropTotals(denominations: CashDenominationBreakdown): {
  totalPieces: number;
  calculatedCash: number;
} {
  let totalPieces = 0;
  let calculatedCash = 0;
  for (const [key, value] of DENOM_VALUES) {
    const count = denominations[key] ?? 0;
    if (count > 0) {
      totalPieces += count;
      calculatedCash += count * value;
    }
  }
  return { totalPieces, calculatedCash: round2(calculatedCash) };
}

async function getCurrentFuelRates(
  stationId: string,
): Promise<Record<"MS" | "XP95" | "HSD" | "CNG", number>> {
  const db = getDb();
  const prices = await db.fuelPrice.findMany({
    where: { stationId },
    orderBy: [{ fuelType: "asc" }, { effectiveFrom: "desc" }],
  });

  const rates: Record<"MS" | "XP95" | "HSD" | "CNG", number> = {
    MS: 0,
    XP95: 0,
    HSD: 0,
    CNG: 0,
  };
  const seen = new Set<string>();
  for (const p of prices) {
    if (seen.has(p.fuelType)) continue;
    seen.add(p.fuelType);
    rates[p.fuelType] = toNumber(p.ratePerUnit);
  }
  return rates;
}

async function resolveShiftInstance(
  stationId: string,
  businessDate?: string,
  shiftNumber?: number,
) {
  const db = getDb();
  if (businessDate && shiftNumber) {
    return db.shiftInstance.findFirst({
      where: {
        stationId,
        businessDate: parseDateOnly(businessDate),
        shiftNumber,
      },
    });
  }
  if (businessDate) {
    return db.shiftInstance.findFirst({
      where: { stationId, businessDate: parseDateOnly(businessDate) },
      orderBy: { shiftNumber: "desc" },
    });
  }
  if (shiftNumber) {
    return db.shiftInstance.findFirst({
      where: { stationId, shiftNumber },
      orderBy: { businessDate: "desc" },
    });
  }
  return db.shiftInstance.findFirst({
    where: { stationId },
    orderBy: [{ businessDate: "desc" }, { shiftNumber: "desc" }],
  });
}

async function getOrCreateShiftInstance(
  tx: Prisma.TransactionClient,
  stationId: string,
  businessDate: string,
  shiftNumber: number,
) {
  const dateObj = parseDateOnly(businessDate);
  const existing = await tx.shiftInstance.findUnique({
    where: {
      stationId_businessDate_shiftNumber: {
        stationId,
        businessDate: dateObj,
        shiftNumber,
      },
    },
  });
  if (existing) return existing;

  return tx.shiftInstance.create({
    data: {
      stationId,
      businessDate: dateObj,
      shiftNumber,
      shiftCode: `S${shiftNumber}`,
      status: "OPEN",
    },
  });
}

function assertCashDropPermission(ctx: AuthContext): void {
  if (
    !hasPermission(ctx.role, "cash:deposit_submit") &&
    !hasPermission(ctx.role, "cash:drawer_mutate")
  ) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission 'cash:deposit_submit' or 'cash:drawer_mutate'.`,
    );
  }
}

export async function getAssignmentsOverview(
  ctx: AuthContext,
  query: AssignmentsOverviewQueryInput,
) {
  assertPermission(ctx, "assignments:read");
  const db = getDb();

  const shift = await resolveShiftInstance(
    ctx.stationId,
    query.businessDate,
    query.shiftNumber,
  );
  const targetDateStr =
    query.businessDate ??
    (shift ? formatDateOnly(shift.businessDate) : formatDateOnly(new Date()));
  const targetDateObj = parseDateOnly(targetDateStr);

  const [fuelRates, tanks, allPumps, cas, dayShifts] = await Promise.all([
    getCurrentFuelRates(ctx.stationId),
    db.tank.findMany({
      where: { stationId: ctx.stationId },
      orderBy: { code: "asc" },
      include: {
        deliveries: { select: { qtyLitres: true } },
        snapshotReadings: {
          select: {
            openingMeter: true,
            closingMeter: true,
            testingQty: true,
          },
        },
      },
    }),
    db.pump.findMany({
      where: { stationId: ctx.stationId },
      orderBy: [{ rowNum: "asc" }, { number: "asc" }],
      include: {
        nozzles: {
          where: { isActive: true },
          orderBy: [{ side: "asc" }, { slot: "asc" }],
        },
      },
    }),
    db.employee.findMany({
      where: { stationId: ctx.stationId, role: "CA", status: "ACTIVE" },
      orderBy: { empCode: "asc" },
      select: { id: true, name: true, empCode: true },
    }),
    db.shiftInstance.findMany({
      where: { stationId: ctx.stationId, businessDate: targetDateObj },
      orderBy: { shiftNumber: "asc" },
      select: { id: true, shiftNumber: true, shiftCode: true, status: true },
    }),
  ]);

  const shiftIdsForDay = dayShifts.map((s) => s.id);
  const activeAssignments = shift
    ? await db.pumpAssignment.findMany({
        where: {
          shiftInstanceId: shift.id,
          status: "ACTIVE",
        },
        include: {
          ca: { select: { id: true, name: true, empCode: true } },
        },
        orderBy: { startAt: "asc" },
      })
    : [];

  const assignmentByNozzle = new Map(
    activeAssignments.map((a) => [a.nozzleId, a]),
  );

  const [handoversRaw, historyRaw, cashDropsRaw, handoverAuditsRaw] =
    shiftIdsForDay.length > 0
      ? await Promise.all([
          db.caHandover.findMany({
            where: { shiftInstanceId: { in: shiftIdsForDay } },
            orderBy: { handoverAt: "desc" },
            include: {
              outgoingCa: { select: { id: true, name: true, empCode: true } },
              incomingCa: { select: { id: true, name: true, empCode: true } },
              assignment: {
                select: {
                  pumpId: true,
                  side: true,
                  pump: { select: { unitLabel: true } },
                },
              },
              shiftInstance: {
                select: { shiftNumber: true, businessDate: true },
              },
            },
          }),
          db.pumpAssignment.findMany({
            where: {
              shiftInstanceId: { in: shiftIdsForDay },
              status: { in: ["ACTIVE", "HANDED_OVER", "COMPLETED"] },
            },
            orderBy: [{ startAt: "desc" }],
            include: {
              ca: { select: { id: true, name: true, empCode: true } },
              pump: { select: { id: true, unitLabel: true, number: true } },
              nozzle: { select: { id: true, displayCode: true, fuelType: true } },
              shiftInstance: { select: { shiftNumber: true, shiftCode: true } },
            },
          }),
          db.caDeposit.findMany({
            where: { shiftInstanceId: { in: shiftIdsForDay } },
            orderBy: { occurredAt: "desc" },
            include: {
              ca: { select: { id: true, name: true, empCode: true } },
              cashier: { select: { id: true, name: true, empCode: true } },
              shiftInstance: { select: { shiftNumber: true, shiftCode: true } },
            },
          }),
          db.auditLog.findMany({
            where: {
              stationId: ctx.stationId,
              action: "CA_HANDOVER_CREATED",
              entityType: "CaHandover",
            },
            orderBy: { createdAt: "desc" },
            take: 100,
            select: { entityId: true, afterState: true, createdAt: true },
          }),
        ])
      : [[], [], [], []];

  // Underground tank quick-links
  const tankQuickLinks = tanks.map((t) => {
    const capacity = toNumber(t.capacityLitres);
    const opening = toNumber(t.openingStockLitres);
    const received = t.deliveries.reduce((sum, d) => sum + toNumber(d.qtyLitres), 0);
    const netSold = sumNetSoldFromReadings(t.snapshotReadings);
    const bookStockLitres = computeTankBookStock(opening, received, netSold);
    return {
      id: t.id,
      code: t.code,
      name: t.name,
      fuelType: t.fuelType,
      bookStockLitres,
      fillPercent: round2(fillPercent(capacity, bookStockLitres)),
    };
  });

  // Summary counters across all pumps
  let totalNozzles = 0;
  let totalPairs = 0;
  let assignedPairs = 0;

  const pumpsLayout = allPumps.map((pump) => {
    totalNozzles += pump.nozzles.length;
    const sides: Array<"FRONT" | "BACK"> = ["FRONT", "BACK"];
    const pairs = sides
      .map((side) => {
        const sideNozzles = pump.nozzles.filter((n) => n.side === side);
        if (sideNozzles.length === 0) return null;
        totalPairs += 1;
        const firstAssigned = sideNozzles
          .map((n) => assignmentByNozzle.get(n.id))
          .find((a) => a !== undefined);
        if (firstAssigned) assignedPairs += 1;
        return {
          side,
          assignedCa: firstAssigned
            ? {
                id: firstAssigned.ca.id,
                name: firstAssigned.ca.name,
                empCode: firstAssigned.ca.empCode,
                assignmentId: firstAssigned.id,
                startAt: firstAssigned.startAt.toISOString(),
                endAt: firstAssigned.endAt.toISOString(),
                timeRange: formatTimeRange(
                  firstAssigned.startAt,
                  firstAssigned.endAt,
                ),
              }
            : null,
          nozzles: sideNozzles.map((n) => ({
            id: n.id,
            displayCode: n.displayCode,
            fuelType: n.fuelType,
            slot: n.slot,
            tankId: n.tankId,
          })),
        };
      })
      .filter((p): p is NonNullable<typeof p> => p !== null);

    return {
      id: pump.id,
      number: pump.number,
      unitLabel: pump.unitLabel,
      pumpType: pump.pumpType,
      rowNum: pump.rowNum,
      status: pump.status,
      pairs,
    };
  });

  // Filtered nozzle list
  const nozzleList = allPumps.flatMap((pump) => {
    if (query.pumpId && pump.id !== query.pumpId) return [];
    return pump.nozzles.flatMap((nozzle) => {
      if (query.fuelType && nozzle.fuelType !== query.fuelType) return [];
      const assignment = assignmentByNozzle.get(nozzle.id);
      if (query.caId && assignment?.caId !== query.caId) return [];

      const computedStatus: "ASSIGNED" | "UNASSIGNED" | "MAINTENANCE" =
        pump.status === "MAINTENANCE"
          ? "MAINTENANCE"
          : assignment
            ? "ASSIGNED"
            : "UNASSIGNED";

      if (query.status === "ASSIGNED" && computedStatus !== "ASSIGNED") {
        return [];
      }
      if (query.status === "UNASSIGNED" && computedStatus !== "UNASSIGNED") {
        return [];
      }

      return [
        {
          nozzleId: nozzle.id,
          displayCode: nozzle.displayCode,
          pumpId: pump.id,
          unitLabel: pump.unitLabel,
          side: nozzle.side,
          fuelType: nozzle.fuelType,
          assignmentId: assignment?.id ?? null,
          assignedCa: assignment
            ? {
                id: assignment.ca.id,
                name: assignment.ca.name,
                empCode: assignment.ca.empCode,
              }
            : null,
          startAt: assignment ? assignment.startAt.toISOString() : null,
          endAt: assignment ? assignment.endAt.toISOString() : null,
          status: computedStatus,
        },
      ];
    });
  });

  const handoversToday = handoversRaw.map((h) => ({
    id: h.id,
    shiftNumber: h.shiftInstance.shiftNumber,
    businessDate: formatDateOnly(h.shiftInstance.businessDate),
    pumpId: h.assignment.pumpId,
    unitLabel: h.assignment.pump.unitLabel,
    side: h.assignment.side,
    outgoingCa: h.outgoingCa,
    incomingCa: h.incomingCa,
    handoverAt: h.handoverAt.toISOString(),
    note: h.note,
    readingSnapshots: h.readingSnapshots,
    totalQty: toNumber(h.totalQty),
    totalAmount: toNumber(h.totalAmount),
  }));

  const historyToday = historyRaw.map((a) => ({
    id: a.id,
    shiftNumber: a.shiftInstance.shiftNumber,
    shiftCode: a.shiftInstance.shiftCode,
    pumpId: a.pumpId,
    unitLabel: a.pump.unitLabel,
    nozzleId: a.nozzleId,
    displayCode: a.nozzle.displayCode,
    fuelType: a.nozzle.fuelType,
    side: a.side,
    ca: a.ca,
    startAt: a.startAt.toISOString(),
    endAt: a.endAt.toISOString(),
    timeRange: formatTimeRange(a.startAt, a.endAt),
    status: a.status,
  }));

  const shiftSummaries = [1, 2, 3].map((sn) => {
    const sHandovers = handoversToday.filter((h) => h.shiftNumber === sn);
    const sObj = dayShifts.find((s) => s.shiftNumber === sn);
    return {
      shiftNumber: sn,
      shiftCode: `S${sn}`,
      status: sObj?.status ?? null,
      totalSales: round2(sHandovers.reduce((sum, h) => sum + h.totalAmount, 0)),
      fuelSold: round2(sHandovers.reduce((sum, h) => sum + h.totalQty, 0)),
      handoversCount: sHandovers.length,
      closedHandovers: sHandovers.length,
      openHandovers: 0,
      shortage: null as number | null,
    };
  });

  const kpis = {
    totalSales: round2(handoversToday.reduce((sum, h) => sum + h.totalAmount, 0)),
    fuelSold: round2(handoversToday.reduce((sum, h) => sum + h.totalQty, 0)),
    handoversCount: handoversToday.length,
    closedHandovers: handoversToday.length,
    openHandovers: 0,
    shortage: null as number | null,
  };

  const dayHandoverIds = new Set(handoversToday.map((h) => h.id));
  const pumpPhotoItems = handoverAuditsRaw
    .filter((a) => dayHandoverIds.has(a.entityId))
    .flatMap((a) => {
      const state = a.afterState as { photoUrl?: string | null } | null;
      if (!state || typeof state.photoUrl !== "string" || state.photoUrl.length === 0) {
        return [];
      }
      return [
        {
          handoverId: a.entityId,
          photoUrl: state.photoUrl,
          createdAt: a.createdAt.toISOString(),
        },
      ];
    });

  const cashDropItems = cashDropsRaw.map((d) => ({
    id: d.id,
    shiftNumber: d.shiftInstance.shiftNumber,
    shiftCode: d.shiftInstance.shiftCode,
    ca: d.ca,
    cashier: d.cashier,
    depositType: d.depositType,
    amount: toNumber(d.amount),
    denominations: d.denominations,
    status: d.status,
    remarks: d.remarks,
    occurredAt: d.occurredAt.toISOString(),
  }));

  const cashDropHistory = {
    totalDrops: cashDropItems.length,
    totalAmount: round2(cashDropItems.reduce((sum, d) => sum + d.amount, 0)),
    drops: cashDropItems,
  };

  return {
    shift: shift
      ? {
          id: shift.id,
          businessDate: formatDateOnly(shift.businessDate),
          shiftNumber: shift.shiftNumber,
          status: shift.status,
        }
      : null,
    summary: {
      totalPumps: allPumps.length,
      totalNozzles,
      totalPairs,
      assignedPairs,
      unassignedPairs: Math.max(0, totalPairs - assignedPairs),
    },
    kpis,
    shiftSummaries,
    fuelRates,
    tanks: tankQuickLinks,
    pumps: pumpsLayout,
    nozzleList,
    handoversToday,
    pumpPhotos: {
      count: pumpPhotoItems.length,
      items: pumpPhotoItems,
    },
    cashDropHistory,
    historyToday,
    filterOptions: {
      pumps: allPumps
        .filter((p) => p.status !== "MAINTENANCE")
        .map((p) => ({ id: p.id, number: p.number, unitLabel: p.unitLabel })),
      cas,
      fuelTypes: ["MS", "XP95", "HSD", "CNG"] as const,
    },
  };
}

export async function assignCaToPair(
  ctx: AuthContext,
  input: AssignPairInput,
) {
  assertPermission(ctx, "assignments:write");
  const db = getDb();

  const { start, end } = resolveShiftWindow(
    input.businessDate,
    input.shiftNumber,
    input.startAt,
    input.endAt,
    input.startTime,
    input.endTime,
  );

  return db.$transaction(async (tx) => {
    const pump = await tx.pump.findFirst({
      where: { id: input.pumpId, stationId: ctx.stationId },
      include: {
        nozzles: {
          where: { side: input.side, isActive: true },
          orderBy: { slot: "asc" },
        },
      },
    });
    if (!pump) {
      throw new NotFoundError("Pump not found in this station.");
    }
    if (pump.status === "MAINTENANCE") {
      throw new ConflictError(
        `Pump ${pump.unitLabel} is under MAINTENANCE and cannot be assigned.`,
      );
    }
    if (pump.nozzles.length === 0) {
      throw new NotFoundError(
        `No active nozzles found for ${pump.unitLabel} side ${input.side}.`,
      );
    }

    const ca = await tx.employee.findFirst({
      where: { id: input.caId, stationId: ctx.stationId, status: "ACTIVE" },
      select: { id: true, name: true, empCode: true },
    });
    if (!ca) {
      throw new NotFoundError("Active CA employee not found in this station.");
    }

    const shift = await getOrCreateShiftInstance(
      tx,
      ctx.stationId,
      input.businessDate,
      input.shiftNumber,
    );

    const nozzleIds = pump.nozzles.map((n) => n.id);
    // Lock nozzles to prevent two different CAs being assigned concurrently
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM nozzles WHERE id IN (${Prisma.join(nozzleIds)}) FOR UPDATE`,
    );

    // Check for overlapping active assignments by a DIFFERENT CA on these nozzles
    const conflicting = await tx.pumpAssignment.findMany({
      where: {
        shiftInstanceId: shift.id,
        nozzleId: { in: nozzleIds },
        status: "ACTIVE",
        caId: { not: ca.id },
        startAt: { lt: end },
        endAt: { gt: start },
      },
      include: {
        nozzle: { select: { displayCode: true } },
        ca: { select: { name: true, empCode: true } },
      },
    });
    if (conflicting.length > 0) {
      const first = conflicting[0]!;
      throw new ConflictError(
        `Nozzle ${first.nozzle.displayCode} is already assigned to ${first.ca.name} (${first.ca.empCode}) during this window.`,
      );
    }

    const existingSameCa = await tx.pumpAssignment.findMany({
      where: {
        shiftInstanceId: shift.id,
        nozzleId: { in: nozzleIds },
        status: "ACTIVE",
        caId: ca.id,
      },
    });
    const existingByNozzle = new Map(existingSameCa.map((a) => [a.nozzleId, a]));

    const beforeState = existingSameCa.map((a) => ({
      id: a.id,
      nozzleId: a.nozzleId,
      caId: a.caId,
      startAt: a.startAt.toISOString(),
      endAt: a.endAt.toISOString(),
      status: a.status,
    }));

    const results = [];
    for (const nozzle of pump.nozzles) {
      const existing = existingByNozzle.get(nozzle.id);
      if (existing) {
        const updated = await tx.pumpAssignment.update({
          where: { id: existing.id },
          data: { startAt: start, endAt: end },
        });
        results.push(updated);
      } else {
        const created = await tx.pumpAssignment.create({
          data: {
            shiftInstanceId: shift.id,
            pumpId: pump.id,
            nozzleId: nozzle.id,
            side: input.side,
            caId: ca.id,
            startAt: start,
            endAt: end,
            status: "ACTIVE",
          },
        });
        results.push(created);
      }
    }

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "ASSIGNMENT_PAIR_UPSERT",
        entityType: "PumpAssignment",
        entityId: results[0]!.id,
        beforeState: beforeState.length > 0 ? beforeState : Prisma.JsonNull,
        afterState: results.map((r) => ({
          id: r.id,
          nozzleId: r.nozzleId,
          caId: r.caId,
          startAt: r.startAt.toISOString(),
          endAt: r.endAt.toISOString(),
          status: r.status,
        })),
      },
    });

    return {
      shiftInstanceId: shift.id,
      pumpId: pump.id,
      side: input.side,
      ca,
      assignments: results.map((r) => ({
        id: r.id,
        nozzleId: r.nozzleId,
        startAt: r.startAt.toISOString(),
        endAt: r.endAt.toISOString(),
        status: r.status,
      })),
    };
  });
}

export async function removeAssignment(ctx: AuthContext, assignmentId: string) {
  assertPermission(ctx, "assignments:write");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.pumpAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        pump: { select: { stationId: true } },
      },
    });
    if (!existing || existing.pump.stationId !== ctx.stationId) {
      throw new NotFoundError("Assignment not found in this station.");
    }
    if (existing.status !== "ACTIVE") {
      throw new ConflictError(
        `Only ACTIVE assignments can be removed (current status: ${existing.status}).`,
      );
    }

    const updated = await tx.pumpAssignment.update({
      where: { id: existing.id },
      data: { status: "CANCELLED" },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "ASSIGNMENT_CANCELLED",
        entityType: "PumpAssignment",
        entityId: existing.id,
        beforeState: {
          status: existing.status,
          caId: existing.caId,
          nozzleId: existing.nozzleId,
        },
        afterState: {
          status: updated.status,
          caId: updated.caId,
          nozzleId: updated.nozzleId,
        },
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      nozzleId: updated.nozzleId,
      caId: updated.caId,
    };
  });
}

export async function createMidShiftHandover(
  ctx: AuthContext,
  input: CreateHandoverInput,
) {
  assertPermission(ctx, "handovers:create");
  const db = getDb();

  const handoverAt = input.handoverAt ? new Date(input.handoverAt) : new Date();
  const fuelRates = await getCurrentFuelRates(ctx.stationId);

  return db.$transaction(async (tx) => {
    const pump = await tx.pump.findFirst({
      where: { id: input.pumpId, stationId: ctx.stationId },
      include: {
        nozzles: { where: { side: input.side, isActive: true } },
      },
    });
    if (!pump) {
      throw new NotFoundError("Pump not found in this station.");
    }
    if (pump.nozzles.length === 0) {
      throw new NotFoundError("No active nozzles found for this pump side.");
    }

    const incomingCa = await tx.employee.findFirst({
      where: {
        id: input.incomingCaId,
        stationId: ctx.stationId,
        status: "ACTIVE",
      },
      select: { id: true, name: true, empCode: true },
    });
    if (!incomingCa) {
      throw new NotFoundError("Incoming CA not found in this station.");
    }

    const shift = await tx.shiftInstance.findUnique({
      where: {
        stationId_businessDate_shiftNumber: {
          stationId: ctx.stationId,
          businessDate: parseDateOnly(input.businessDate),
          shiftNumber: input.shiftNumber,
        },
      },
    });
    if (!shift) {
      throw new NotFoundError("Shift instance not found for handover.");
    }

    const nozzleIds = pump.nozzles.map((n) => n.id);
    await tx.$queryRaw(
      Prisma.sql`SELECT id FROM nozzles WHERE id IN (${Prisma.join(nozzleIds)}) FOR UPDATE`,
    );

    const activeAssignments = await tx.pumpAssignment.findMany({
      where: {
        shiftInstanceId: shift.id,
        nozzleId: { in: nozzleIds },
        status: "ACTIVE",
      },
      include: {
        nozzle: true,
      },
    });
    if (activeAssignments.length === 0) {
      throw new ConflictError(
        "No active assignment found on this pump side to hand over.",
      );
    }

    const outgoingCaId = activeAssignments[0]!.caId;
    if (outgoingCaId === incomingCa.id) {
      throw new ValidationError(
        "Incoming CA must be different from the outgoing CA.",
      );
    }

    const readingsInputByNozzle = new Map(
      input.readings.map((r) => [r.nozzleId, r]),
    );
    const readingSnapshots: Array<{
      nozzleId: string;
      displayCode: string;
      fuelType: string;
      openingMeter: number;
      closingMeter: number;
      testingQty: number;
      soldQty: number;
      rate: number;
      saleValue: number;
    }> = [];

    let totalQty = 0;
    let totalAmount = 0;
    const newAssignments = [];

    for (const assignment of activeAssignments) {
      const rInput = readingsInputByNozzle.get(assignment.nozzleId);
      if (!rInput) {
        throw new ValidationError(
          `Missing meter reading for nozzle ${assignment.nozzle.displayCode}.`,
        );
      }

      const rate = fuelRates[assignment.nozzle.fuelType];
      const { litres, amount } = handoverNozzleCalc(
        rInput.openingMeter,
        rInput.closingMeter,
        rate,
        rInput.testingQty,
      );

      totalQty += litres;
      totalAmount += amount;

      readingSnapshots.push({
        nozzleId: assignment.nozzleId,
        displayCode: assignment.nozzle.displayCode,
        fuelType: assignment.nozzle.fuelType,
        openingMeter: rInput.openingMeter,
        closingMeter: rInput.closingMeter,
        testingQty: rInput.testingQty,
        soldQty: litres,
        rate,
        saleValue: amount,
      });

      // Close outgoing assignment
      await tx.pumpAssignment.update({
        where: { id: assignment.id },
        data: { status: "HANDED_OVER", endAt: handoverAt },
      });

      // Upsert/update outgoing reading
      const existingOutReading = await tx.nozzleShiftReading.findFirst({
        where: {
          shiftInstanceId: shift.id,
          nozzleId: assignment.nozzleId,
          assignmentId: assignment.id,
        },
      });
      if (existingOutReading) {
        await tx.nozzleShiftReading.update({
          where: { id: existingOutReading.id },
          data: {
            openingMeter: rInput.openingMeter,
            closingMeter: rInput.closingMeter,
            testingQty: rInput.testingQty,
            rate,
          },
        });
      } else {
        await tx.nozzleShiftReading.create({
          data: {
            shiftInstanceId: shift.id,
            assignmentId: assignment.id,
            nozzleId: assignment.nozzleId,
            tankId: assignment.nozzle.tankId,
            openingMeter: rInput.openingMeter,
            closingMeter: rInput.closingMeter,
            testingQty: rInput.testingQty,
            rate,
          },
        });
      }

      // Create incoming assignment starting at handoverAt
      const incomingEnd =
        assignment.endAt > handoverAt
          ? assignment.endAt
          : new Date(handoverAt.getTime() + 4 * 60 * 60 * 1000);
      const nextAssignment = await tx.pumpAssignment.create({
        data: {
          shiftInstanceId: shift.id,
          pumpId: pump.id,
          nozzleId: assignment.nozzleId,
          side: input.side,
          caId: incomingCa.id,
          startAt: handoverAt,
          endAt: incomingEnd,
          status: "ACTIVE",
        },
      });
      newAssignments.push(nextAssignment);

      // Seed incoming nozzle reading with openingMeter = outgoing closingMeter
      await tx.nozzleShiftReading.create({
        data: {
          shiftInstanceId: shift.id,
          assignmentId: nextAssignment.id,
          nozzleId: assignment.nozzleId,
          tankId: assignment.nozzle.tankId,
          openingMeter: rInput.closingMeter,
          rate,
        },
      });
    }

    const combinedQty = round2(totalQty);
    const combinedAmount = round2(totalAmount);

    const handover = await tx.caHandover.create({
      data: {
        assignmentId: activeAssignments[0]!.id,
        shiftInstanceId: shift.id,
        outgoingCaId,
        incomingCaId: incomingCa.id,
        handoverAt,
        note: input.note ?? null,
        readingSnapshots,
        totalQty: combinedQty,
        totalAmount: combinedAmount,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "CA_HANDOVER_CREATED",
        entityType: "CaHandover",
        entityId: handover.id,
        beforeState: {
          outgoingCaId,
          assignmentIds: activeAssignments.map((a) => a.id),
        },
        afterState: {
          incomingCaId: incomingCa.id,
          newAssignmentIds: newAssignments.map((a) => a.id),
          totalQty: combinedQty,
          totalAmount: combinedAmount,
          photoUrl: input.photoUrl ?? null,
        },
      },
    });

    return {
      id: handover.id,
      shiftInstanceId: shift.id,
      outgoingCaId,
      incomingCaId: incomingCa.id,
      handoverAt: handover.handoverAt.toISOString(),
      readingSnapshots,
      totalQty: combinedQty,
      totalAmount: combinedAmount,
      newAssignmentIds: newAssignments.map((a) => a.id),
    };
  });
}

export async function createMidShiftCashDrop(
  ctx: AuthContext,
  input: CreateCashDropInput,
) {
  assertCashDropPermission(ctx);

  // CA can only submit drops for themselves
  if (ctx.role === "CA" && ctx.employeeId !== input.caId) {
    throw new ForbiddenError("CA can only submit cash drops for themselves.");
  }

  let totalPieces = 0;
  let finalAmount = 0;

  if (input.denominations) {
    const computed = computeCashDropTotals(input.denominations);
    totalPieces = computed.totalPieces;
    finalAmount = computed.calculatedCash;
    if (
      input.amount !== undefined &&
      Math.abs(round2(input.amount) - finalAmount) > 0.01
    ) {
      throw new ValidationError(
        `Provided amount (${round2(input.amount)}) does not match denomination total (${finalAmount}).`,
      );
    }
  } else if (input.amount !== undefined) {
    finalAmount = round2(input.amount);
  }

  if (finalAmount <= 0) {
    throw new ValidationError("Cash drop amount must be greater than zero.");
  }

  const db = getDb();
  const occurredAt = input.occurredAt ? new Date(input.occurredAt) : new Date();

  return db.$transaction(async (tx) => {
    const ca = await tx.employee.findFirst({
      where: { id: input.caId, stationId: ctx.stationId },
      select: { id: true, name: true, empCode: true },
    });
    if (!ca) {
      throw new NotFoundError("CA employee not found in this station.");
    }

    const shift = await getOrCreateShiftInstance(
      tx,
      ctx.stationId,
      input.businessDate,
      input.shiftNumber,
    );

    const deposit = await tx.caDeposit.create({
      data: {
        shiftInstanceId: shift.id,
        caId: ca.id,
        cashierId: ctx.role === "CASHIER" ? ctx.employeeId : null,
        depositType: "CASH",
        amount: finalAmount,
        denominations: input.denominations ?? Prisma.JsonNull,
        status: ctx.role === "CASHIER" || ctx.role === "OWNER" ? "CONFIRMED" : "PENDING",
        remarks: input.remarks ?? null,
        occurredAt,
        confirmedAt: ctx.role === "CASHIER" || ctx.role === "OWNER" ? occurredAt : null,
      },
    });

    // Append-only cash drawer entry
    const drawerEntry = await tx.cashDrawerEntry.create({
      data: {
        stationId: ctx.stationId,
        businessDate: parseDateOnly(input.businessDate),
        shiftInstanceId: shift.id,
        entryType: "CA_CASH",
        amount: finalAmount,
        denominations: input.denominations ?? Prisma.JsonNull,
        sourceRefType: "CaDeposit",
        sourceRefId: deposit.id,
        note: input.remarks ?? `Mid-shift cash drop by ${ca.name} (${ca.empCode})`,
        occurredAt,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "CA_CASH_DROP_CREATED",
        entityType: "CaDeposit",
        entityId: deposit.id,
        afterState: {
          caId: ca.id,
          shiftInstanceId: shift.id,
          amount: finalAmount,
          totalPieces,
          drawerEntryId: drawerEntry.id,
          status: deposit.status,
        },
      },
    });

    return {
      depositId: deposit.id,
      drawerEntryId: drawerEntry.id,
      shiftInstanceId: shift.id,
      ca,
      amount: finalAmount,
      totalPieces,
      denominations: input.denominations ?? null,
      status: deposit.status,
      occurredAt: deposit.occurredAt.toISOString(),
    };
  });
}

export async function listCashDrops(
  ctx: AuthContext,
  query: CashDropsQueryInput,
) {
  assertPermission(ctx, "assignments:read");
  const db = getDb();

  const caId = ctx.role === "CA" ? (ctx.employeeId ?? "__none__") : query.caId;
  const shift = await resolveShiftInstance(
    ctx.stationId,
    query.businessDate,
    query.shiftNumber,
  );

  if (!shift) {
    return {
      shift: null,
      alreadyDeposited: 0,
      drops: [],
    };
  }

  const drops = await db.caDeposit.findMany({
    where: {
      shiftInstanceId: shift.id,
      ...(caId ? { caId } : {}),
    },
    orderBy: { occurredAt: "desc" },
    include: {
      ca: { select: { id: true, name: true, empCode: true } },
    },
  });

  const searchNeedle = query.search?.trim().toLowerCase();
  const filteredDrops = searchNeedle
    ? drops.filter(
        (d) =>
          d.id.toLowerCase().includes(searchNeedle) ||
          d.ca.name.toLowerCase().includes(searchNeedle) ||
          d.ca.empCode.toLowerCase().includes(searchNeedle) ||
          (d.remarks?.toLowerCase().includes(searchNeedle) ?? false),
      )
    : drops;

  const alreadyDeposited = round2(
    filteredDrops.reduce((sum, d) => sum + toNumber(d.amount), 0),
  );

  return {
    shift: {
      id: shift.id,
      businessDate: formatDateOnly(shift.businessDate),
      shiftNumber: shift.shiftNumber,
      status: shift.status,
    },
    alreadyDeposited,
    drops: filteredDrops.map((d) => ({
      id: d.id,
      ca: d.ca,
      depositType: d.depositType,
      amount: toNumber(d.amount),
      denominations: d.denominations,
      status: d.status,
      remarks: d.remarks,
      occurredAt: d.occurredAt.toISOString(),
    })),
  };
}

const SHIFT_LABELS: Record<number, string> = {
  1: "Shift 1 · Morning",
  2: "Shift 2 · Evening",
  3: "Shift 3 · Night",
};

const ONES = [
  "",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Eleven",
  "Twelve",
  "Thirteen",
  "Fourteen",
  "Fifteen",
  "Sixteen",
  "Seventeen",
  "Eighteen",
  "Nineteen",
];
const TENS = [
  "",
  "",
  "Twenty",
  "Thirty",
  "Forty",
  "Fifty",
  "Sixty",
  "Seventy",
  "Eighty",
  "Ninety",
];

function twoDigitsToWords(n: number): string {
  if (n < 20) return ONES[n] ?? "";
  const t = Math.floor(n / 10);
  const o = n % 10;
  return `${TENS[t] ?? ""}${o ? ` ${ONES[o] ?? ""}` : ""}`.trim();
}

function integerToIndianWords(num: number): string {
  if (num === 0) return "Zero";
  let n = Math.floor(Math.abs(num));
  const parts: string[] = [];

  const crore = Math.floor(n / 10000000);
  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} Crore`);
    n %= 10000000;
  }
  const lakh = Math.floor(n / 100000);
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} Lakh`);
    n %= 100000;
  }
  const thousand = Math.floor(n / 1000);
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} Thousand`);
    n %= 1000;
  }
  const hundred = Math.floor(n / 100);
  if (hundred > 0) {
    parts.push(`${ONES[hundred] ?? ""} Hundred`);
    n %= 100;
  }
  if (n > 0) {
    parts.push(twoDigitsToWords(n));
  }
  return parts.join(" ").trim();
}

export function amountToRupeesWords(amount: number): string {
  const rounded = round2(amount);
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);
  if (paise > 0) {
    return `Rupees ${integerToIndianWords(rupees)} and ${twoDigitsToWords(paise)} Paise Only`;
  }
  return `Rupees ${integerToIndianWords(rupees)} Only`;
}

export async function getCashDropReceipt(ctx: AuthContext, depositId: string) {
  assertPermission(ctx, "assignments:read");
  const db = getDb();

  const deposit = await db.caDeposit.findUnique({
    where: { id: depositId },
    include: {
      ca: { select: { id: true, name: true, empCode: true, phone: true } },
      cashier: { select: { id: true, name: true, empCode: true } },
      shiftInstance: {
        include: {
          station: {
            select: { name: true, address: true, phone: true },
          },
        },
      },
    },
  });

  if (!deposit || deposit.shiftInstance.stationId !== ctx.stationId) {
    throw new NotFoundError("Cash drop receipt not found in this station.");
  }

  if (ctx.role === "CA" && ctx.employeeId !== deposit.caId) {
    throw new ForbiddenError("You can only view your own cash drop receipts.");
  }

  const [sameShiftDrops, caAssignments] = await Promise.all([
    db.caDeposit.findMany({
      where: {
        shiftInstanceId: deposit.shiftInstanceId,
        caId: deposit.caId,
      },
      select: { amount: true },
    }),
    db.pumpAssignment.findMany({
      where: {
        shiftInstanceId: deposit.shiftInstanceId,
        caId: deposit.caId,
      },
      include: {
        pump: { select: { unitLabel: true } },
        nozzle: { select: { displayCode: true, slot: true } },
      },
      orderBy: [{ startAt: "asc" }],
    }),
  ]);

  const totalDroppedThisShift = round2(
    sameShiftDrops.reduce((sum, d) => sum + toNumber(d.amount), 0),
  );

  // Format deterministic receipt number: CD-YYMMDD-<last 3 chars or suffix>
  const bDate = formatDateOnly(deposit.shiftInstance.businessDate);
  const yyMmDd = `${bDate.slice(2, 4)}${bDate.slice(5, 7)}${bDate.slice(8, 10)}`;
  const receiptNo = `CD-${yyMmDd}-${deposit.id.slice(-3).toUpperCase()}`;

  let pumpNozzles: string | null = null;
  if (caAssignments.length > 0) {
    const first = caAssignments[0]!;
    const sideLabel =
      first.side === "FRONT" ? "Front" : first.side === "BACK" ? "Back" : "";
    const slots = caAssignments
      .filter((a) => a.pumpId === first.pumpId && a.side === first.side)
      .map((a) => `N${a.nozzle.slot}`);
    const slotText =
      slots.length > 1
        ? `(${slots[0]}–${slots[slots.length - 1]})`
        : slots.length === 1
          ? `(${slots[0]})`
          : "";
    pumpNozzles = `${first.pump.unitLabel}${sideLabel ? ` · ${sideLabel}` : ""}${slotText ? ` ${slotText}` : ""}`;
  }

  const amount = toNumber(deposit.amount);

  return {
    id: deposit.id,
    receiptNo,
    occurredAt: deposit.occurredAt.toISOString(),
    station: deposit.shiftInstance.station,
    amount,
    amountInWords: amountToRupeesWords(amount),
    ca: deposit.ca,
    shift: {
      shiftNumber: deposit.shiftInstance.shiftNumber,
      shiftCode: deposit.shiftInstance.shiftCode,
      label:
        SHIFT_LABELS[deposit.shiftInstance.shiftNumber] ??
        `Shift ${deposit.shiftInstance.shiftNumber}`,
      businessDate: bDate,
    },
    pumpNozzles,
    receivedBy: deposit.cashier,
    totalDroppedThisShift,
    status: deposit.status,
    denominations: deposit.denominations,
    remarks: deposit.remarks,
  };
}

