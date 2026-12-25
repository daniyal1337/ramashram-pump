import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import {
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { fillPercent, netSale } from "@/lib/domain/calc";
import {
  computeTankBookStock,
  sumNetSoldFromReadings,
} from "@/server/modules/stock/stock.service";
import type {
  ForecourtQueryInput,
  RemapNozzleTankInput,
  UpdatePumpStatusInput,
} from "./pumps.schema";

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

function formatTimeRange(startAt: Date, endAt: Date): string {
  const fmt = (d: Date) => {
    const h = String(d.getUTCHours()).padStart(2, "0");
    const m = String(d.getUTCMinutes()).padStart(2, "0");
    return `${h}:${m}`;
  };
  return `${fmt(startAt)} - ${fmt(endAt)}`;
}

export type PumpDisplayStatus =
  | "Maintenance"
  | "Closing pending"
  | "CA assigned"
  | "Active";

export function computePumpDisplayStatus(params: {
  pumpStatus: "ACTIVE" | "MAINTENANCE";
  hasAssignedCa: boolean;
  hasOpenReadingWithoutClose: boolean;
}): PumpDisplayStatus {
  if (params.pumpStatus === "MAINTENANCE") return "Maintenance";
  if (params.hasOpenReadingWithoutClose) return "Closing pending";
  if (params.hasAssignedCa) return "CA assigned";
  return "Active";
}

export async function getCurrentFuelRatesMap(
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

async function resolveTargetShift(
  stationId: string,
  query: ForecourtQueryInput,
) {
  const db = getDb();
  if (query.businessDate && query.shiftNumber) {
    return db.shiftInstance.findFirst({
      where: {
        stationId,
        businessDate: parseDateOnly(query.businessDate),
        shiftNumber: query.shiftNumber,
      },
    });
  }
  if (query.businessDate) {
    return db.shiftInstance.findFirst({
      where: {
        stationId,
        businessDate: parseDateOnly(query.businessDate),
      },
      orderBy: { shiftNumber: "desc" },
    });
  }
  if (query.shiftNumber) {
    return db.shiftInstance.findFirst({
      where: {
        stationId,
        shiftNumber: query.shiftNumber,
      },
      orderBy: [{ businessDate: "desc" }],
    });
  }
  return db.shiftInstance.findFirst({
    where: { stationId },
    orderBy: [{ businessDate: "desc" }, { shiftNumber: "desc" }],
  });
}

async function getTankQuickLinks(stationId: string) {
  const db = getDb();
  const tanks = await db.tank.findMany({
    where: { stationId },
    orderBy: { code: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      fuelType: true,
      capacityLitres: true,
      openingStockLitres: true,
    },
  });

  return Promise.all(
    tanks.map(async (tank) => {
      const [deliveriesAgg, readings] = await Promise.all([
        db.fuelDelivery.aggregate({
          where: { tankId: tank.id },
          _sum: { qtyLitres: true },
        }),
        db.nozzleShiftReading.findMany({
          where: { tankId: tank.id, closingMeter: { not: null } },
          select: { openingMeter: true, closingMeter: true, testingQty: true },
        }),
      ]);

      const delivered = round2(toNumber(deliveriesAgg._sum.qtyLitres));
      const netSold = sumNetSoldFromReadings(readings);
      const bookStockLitres = computeTankBookStock(
        toNumber(tank.openingStockLitres),
        delivered,
        netSold,
      );
      const capacity = toNumber(tank.capacityLitres);

      return {
        id: tank.id,
        code: tank.code,
        name: tank.name,
        fuelType: tank.fuelType,
        bookStockLitres,
        fillPercent: round2(fillPercent(capacity, bookStockLitres)),
      };
    }),
  );
}

export async function listPumps(ctx: AuthContext) {
  assertPermission(ctx, "pumps:read");
  const db = getDb();

  const pumps = await db.pump.findMany({
    where: { stationId: ctx.stationId },
    orderBy: [{ rowNum: "asc" }, { number: "asc" }],
    include: {
      nozzles: {
        orderBy: [{ side: "asc" }, { slot: "asc" }],
        include: {
          tank: { select: { id: true, code: true, name: true, fuelType: true } },
        },
      },
    },
  });

  return pumps.map((p) => ({
    id: p.id,
    stationId: p.stationId,
    number: p.number,
    hardwareId: p.hardwareId,
    unitLabel: p.unitLabel,
    pumpType: p.pumpType,
    model: p.model,
    rowNum: p.rowNum,
    status: p.status,
    nozzles: p.nozzles.map((n) => ({
      id: n.id,
      displayCode: n.displayCode,
      fuelType: n.fuelType,
      side: n.side,
      slot: n.slot,
      tankId: n.tankId,
      tankName: n.tank?.name ?? null,
      cngCascadeCode: n.cngCascadeCode,
      isActive: n.isActive,
    })),
  }));
}

export async function getForecourtOverview(
  ctx: AuthContext,
  query: ForecourtQueryInput,
) {
  assertPermission(ctx, "pumps:read");
  const db = getDb();

  const [shift, rates, pumps, tankQuickLinks] = await Promise.all([
    resolveTargetShift(ctx.stationId, query),
    getCurrentFuelRatesMap(ctx.stationId),
    db.pump.findMany({
      where: { stationId: ctx.stationId },
      orderBy: [{ rowNum: "asc" }, { number: "asc" }],
      include: {
        nozzles: {
          orderBy: [{ side: "asc" }, { slot: "asc" }],
          include: {
            tank: { select: { id: true, code: true, name: true } },
          },
        },
      },
    }),
    getTankQuickLinks(ctx.stationId),
  ]);

  const targetDate = shift?.businessDate ?? (query.businessDate ? parseDateOnly(query.businessDate) : null);

  // Fetch all shifts on the same businessDate for today's cumulative pump sales
  const dayShiftIds = targetDate
    ? (
        await db.shiftInstance.findMany({
          where: { stationId: ctx.stationId, businessDate: targetDate },
          select: { id: true },
        })
      ).map((s) => s.id)
    : [];

  const [dayReadings, shiftAssignments] = await Promise.all([
    dayShiftIds.length > 0
      ? db.nozzleShiftReading.findMany({
          where: { shiftInstanceId: { in: dayShiftIds } },
          select: {
            shiftInstanceId: true,
            nozzleId: true,
            openingMeter: true,
            closingMeter: true,
            testingQty: true,
            rate: true,
          },
        })
      : Promise.resolve([]),
    shift
      ? db.pumpAssignment.findMany({
          where: { shiftInstanceId: shift.id, status: "ACTIVE" },
          include: {
            ca: { select: { id: true, name: true, empCode: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  const nozzleToPump = new Map<string, string>();
  for (const p of pumps) {
    for (const n of p.nozzles) {
      nozzleToPump.set(n.id, p.id);
    }
  }

  const pumpDaySales = new Map<string, { litres: number; amount: number }>();
  const pumpOpenReadingNoClose = new Set<string>();

  for (const r of dayReadings) {
    const pumpId = nozzleToPump.get(r.nozzleId);
    if (!pumpId) continue;

    if (shift && r.shiftInstanceId === shift.id && r.closingMeter == null) {
      pumpOpenReadingNoClose.add(pumpId);
    }

    const qty = netSale(
      toNumber(r.openingMeter),
      r.closingMeter == null ? null : toNumber(r.closingMeter),
      toNumber(r.testingQty),
    );
    const val = round2(qty * toNumber(r.rate));
    const current = pumpDaySales.get(pumpId) ?? { litres: 0, amount: 0 };
    current.litres = round2(current.litres + qty);
    current.amount = round2(current.amount + val);
    pumpDaySales.set(pumpId, current);
  }

  const assignmentByNozzle = new Map<
    string,
    (typeof shiftAssignments)[number]
  >();
  for (const a of shiftAssignments) {
    assignmentByNozzle.set(a.nozzleId, a);
  }

  let totalNozzles = 0;
  let activeDispensers = 0;
  let pairsAssigned = 0;
  let totalPairs = 0;
  let forecourtSalesAmount = 0;
  let forecourtSalesLitres = 0;
  const maintenancePumpLabels: string[] = [];

  const pumpItems = pumps.map((p) => {
    totalNozzles += p.nozzles.length;
    if (p.status === "ACTIVE") activeDispensers += 1;
    else maintenancePumpLabels.push(p.unitLabel);

    const sales = pumpDaySales.get(p.id) ?? { litres: 0, amount: 0 };
    forecourtSalesLitres = round2(forecourtSalesLitres + sales.litres);
    forecourtSalesAmount = round2(forecourtSalesAmount + sales.amount);

    const sides: Array<"FRONT" | "BACK"> = ["FRONT", "BACK"];
    const pairs = sides.map((side) => {
      const sideNozzles = p.nozzles.filter((n) => n.side === side);
      if (sideNozzles.length > 0) totalPairs += 1;

      const assigned = sideNozzles
        .map((n) => assignmentByNozzle.get(n.id))
        .find((a) => a !== undefined);

      if (assigned && sideNozzles.length > 0 && p.status === "ACTIVE") {
        pairsAssigned += 1;
      }

      return {
        side,
        assignedCa:
          p.status === "MAINTENANCE" || !assigned
            ? null
            : {
                id: assigned.ca.id,
                name: assigned.ca.name,
                empCode: assigned.ca.empCode,
                timeRange: formatTimeRange(assigned.startAt, assigned.endAt),
              },
        nozzles: sideNozzles.map((n) => ({
          id: n.id,
          displayCode: n.displayCode,
          fuelType: n.fuelType,
          slot: n.slot,
          tankId: n.tankId,
          tankName: n.tank?.name ?? null,
        })),
      };
    });

    const hasAssignedCa =
      p.status === "ACTIVE" && pairs.some((pair) => pair.assignedCa !== null);

    const displayStatus = computePumpDisplayStatus({
      pumpStatus: p.status,
      hasAssignedCa,
      hasOpenReadingWithoutClose: pumpOpenReadingNoClose.has(p.id),
    });

    return {
      id: p.id,
      number: p.number,
      hardwareId: p.hardwareId,
      unitLabel: p.unitLabel,
      pumpType: p.pumpType,
      model: p.model,
      rowNum: p.rowNum,
      status: p.status,
      todaySalesAmount: sales.amount,
      todaySalesLitres: sales.litres,
      displayStatus,
      pairs,
    };
  });

  return {
    shift: shift
      ? {
          id: shift.id,
          businessDate: shift.businessDate.toISOString().slice(0, 10),
          shiftNumber: shift.shiftNumber,
          status: shift.status,
        }
      : null,
    summary: {
      activeDispensers,
      totalDispensers: pumps.length,
      totalNozzles,
      pairsAssigned,
      totalPairs,
      forecourtSalesAmount,
      forecourtSalesLitres,
      maintenanceCount: maintenancePumpLabels.length,
      maintenancePumpLabels,
    },
    fuelRates: rates,
    pumps: pumpItems,
    tanks: tankQuickLinks,
  };
}

export async function getPumpDetail(
  ctx: AuthContext,
  pumpId: string,
  query: ForecourtQueryInput,
) {
  assertPermission(ctx, "pumps:read");
  const db = getDb();

  const pump = await db.pump.findUnique({
    where: { id: pumpId },
    include: {
      nozzles: {
        orderBy: [{ side: "asc" }, { slot: "asc" }],
        include: {
          tank: { select: { id: true, code: true, name: true, fuelType: true } },
        },
      },
    },
  });

  if (!pump) {
    throw new NotFoundError("Pump not found.");
  }
  assertSameStation(ctx, pump.stationId);

  const [shift, rates, availableTanks] = await Promise.all([
    resolveTargetShift(ctx.stationId, query),
    getCurrentFuelRatesMap(ctx.stationId),
    db.tank.findMany({
      where: { stationId: ctx.stationId },
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, fuelType: true },
    }),
  ]);

  const targetDate = shift?.businessDate ?? (query.businessDate ? parseDateOnly(query.businessDate) : null);

  const dayShiftIds = targetDate
    ? (
        await db.shiftInstance.findMany({
          where: { stationId: ctx.stationId, businessDate: targetDate },
          select: { id: true },
        })
      ).map((s) => s.id)
    : [];

  const nozzleIds = pump.nozzles.map((n) => n.id);

  const [dayReadings, shiftAssignments] = await Promise.all([
    dayShiftIds.length > 0 && nozzleIds.length > 0
      ? db.nozzleShiftReading.findMany({
          where: {
            shiftInstanceId: { in: dayShiftIds },
            nozzleId: { in: nozzleIds },
          },
          orderBy: { updatedAt: "desc" },
        })
      : Promise.resolve([]),
    shift && nozzleIds.length > 0
      ? db.pumpAssignment.findMany({
          where: {
            shiftInstanceId: shift.id,
            pumpId: pump.id,
            status: "ACTIVE",
          },
          include: {
            ca: { select: { id: true, name: true, empCode: true } },
          },
        })
      : Promise.resolve([]),
  ]);

  let todayPumpSaleLitres = 0;
  let todayPumpSaleAmount = 0;

  const latestReadingByNozzle = new Map<string, (typeof dayReadings)[number]>();
  for (const r of dayReadings) {
    const qty = netSale(
      toNumber(r.openingMeter),
      r.closingMeter == null ? null : toNumber(r.closingMeter),
      toNumber(r.testingQty),
    );
    const val = round2(qty * toNumber(r.rate));
    todayPumpSaleLitres = round2(todayPumpSaleLitres + qty);
    todayPumpSaleAmount = round2(todayPumpSaleAmount + val);

    if (shift && r.shiftInstanceId === shift.id && !latestReadingByNozzle.has(r.nozzleId)) {
      latestReadingByNozzle.set(r.nozzleId, r);
    }
  }

  const assignmentByNozzle = new Map<string, (typeof shiftAssignments)[number]>();
  for (const a of shiftAssignments) {
    assignmentByNozzle.set(a.nozzleId, a);
  }

  const mapNozzle = (n: (typeof pump.nozzles)[number]) => {
    const reading = latestReadingByNozzle.get(n.id);
    const openingMeter = reading ? toNumber(reading.openingMeter) : 0;
    const closingMeter =
      reading && reading.closingMeter != null ? toNumber(reading.closingMeter) : null;
    const testingQty = reading ? toNumber(reading.testingQty) : 0;
    const rate = reading ? toNumber(reading.rate) : rates[n.fuelType];
    const netSaleLitres = round2(netSale(openingMeter, closingMeter, testingQty));
    const saleValue = round2(netSaleLitres * rate);

    return {
      id: n.id,
      displayCode: n.displayCode,
      fuelType: n.fuelType,
      side: n.side,
      slot: n.slot,
      tankId: n.tankId,
      tankName: n.tank?.name ?? null,
      openingMeter,
      closingMeter,
      netSaleLitres,
      saleValue,
      rate,
      isConfirmed: reading?.confirmedAt != null,
    };
  };

  const frontNozzles = pump.nozzles.filter((n) => n.side === "FRONT");
  const backNozzles = pump.nozzles.filter((n) => n.side === "BACK");

  const resolveSideCa = (sideNozzles: (typeof pump.nozzles)[number][]) => {
    if (pump.status === "MAINTENANCE") return null;
    const found = sideNozzles
      .map((n) => assignmentByNozzle.get(n.id))
      .find((a) => a !== undefined);
    if (!found) return null;
    return {
      id: found.ca.id,
      name: found.ca.name,
      empCode: found.ca.empCode,
      timeRange: formatTimeRange(found.startAt, found.endAt),
    };
  };

  const fuels = Array.from(new Set(pump.nozzles.map((n) => n.fuelType)));

  return {
    id: pump.id,
    number: pump.number,
    hardwareId: pump.hardwareId,
    unitLabel: pump.unitLabel,
    pumpType: pump.pumpType,
    model: pump.model,
    rowNum: pump.rowNum,
    status: pump.status,
    fuels,
    kpis: {
      status: pump.status,
      todayPumpSaleAmount,
      todayPumpSaleLitres,
      frontCa: resolveSideCa(frontNozzles),
      backCa: resolveSideCa(backNozzles),
    },
    frontPair: frontNozzles.map(mapNozzle),
    backPair: backNozzles.map(mapNozzle),
    availableTanks,
  };
}

export async function updatePumpStatus(
  ctx: AuthContext,
  pumpId: string,
  input: UpdatePumpStatusInput,
) {
  assertPermission(ctx, "pumps:maintenance");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const pump = await tx.pump.findUnique({ where: { id: pumpId } });
    if (!pump) {
      throw new NotFoundError("Pump not found.");
    }
    assertSameStation(ctx, pump.stationId);

    const updated = await tx.pump.update({
      where: { id: pump.id },
      data: { status: input.status },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "pump.status_updated",
        entityType: "Pump",
        entityId: pump.id,
        beforeState: { status: pump.status },
        afterState: { status: input.status },
      },
    });

    return {
      id: updated.id,
      unitLabel: updated.unitLabel,
      status: updated.status,
    };
  });
}

export async function remapNozzleTank(
  ctx: AuthContext,
  pumpId: string,
  nozzleId: string,
  input: RemapNozzleTankInput,
) {
  assertPermission(ctx, "pumps:write");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const pump = await tx.pump.findUnique({ where: { id: pumpId } });
    if (!pump) {
      throw new NotFoundError("Pump not found.");
    }
    assertSameStation(ctx, pump.stationId);

    const nozzle = await tx.nozzle.findFirst({
      where: { id: nozzleId, pumpId: pump.id },
    });
    if (!nozzle) {
      throw new NotFoundError("Nozzle not found on this pump.");
    }

    if (input.tankId !== null) {
      if (nozzle.fuelType === "CNG") {
        throw new ValidationError("CNG nozzles cannot be connected to a liquid tank.");
      }

      const targetTank = await tx.tank.findUnique({
        where: { id: input.tankId },
      });
      if (!targetTank) {
        throw new NotFoundError("Target tank not found.");
      }
      assertSameStation(ctx, targetTank.stationId);

      if (targetTank.fuelType !== nozzle.fuelType) {
        throw new ValidationError(
          `Cannot connect ${nozzle.fuelType} nozzle ${nozzle.displayCode} to ${targetTank.fuelType} tank ${targetTank.name}.`,
        );
      }
    }

    const updated = await tx.nozzle.update({
      where: { id: nozzle.id },
      data: { tankId: input.tankId },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "nozzle.tank_remapped",
        entityType: "Nozzle",
        entityId: nozzle.id,
        beforeState: { tankId: nozzle.tankId },
        afterState: { tankId: input.tankId },
      },
    });

    return {
      id: updated.id,
      pumpId: updated.pumpId,
      displayCode: updated.displayCode,
      fuelType: updated.fuelType,
      tankId: updated.tankId,
    };
  });
}

