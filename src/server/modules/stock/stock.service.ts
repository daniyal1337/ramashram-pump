import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import {
  daysOfStock,
  deliveryFits,
  fillPercent,
  netSale,
  recommendedRefill,
  refillPriority,
  stockVariation,
  tankAvailable,
  type RefillPriority,
} from "@/lib/domain/calc";
import type {
  CreateFuelDeliveryInput,
  CreateFuelPriceInput,
  CreateTankDipInput,
  UpdateTankAlertInput,
} from "./stock.schema";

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

/**
 * Pure book stock formula obeying the station invariant:
 * Testing fuel is poured back into the tank, so it is subtracted from *sales* (via `netSale`),
 * NOT subtracted from tank book stock.
 */
export function computeTankBookStock(
  openingStockLitres: number,
  deliveredLitres: number,
  netSoldLitres: number,
): number {
  return round2(openingStockLitres + deliveredLitres - netSoldLitres);
}

/**
 * Sum net sold litres across a tank's shift readings.
 * Testing fuel is deducted from gross meter movement (so netSale excludes testing).
 */
export function sumNetSoldFromReadings(
  readings: ReadonlyArray<{
    openingMeter: Prisma.Decimal | number;
    closingMeter: Prisma.Decimal | number | null;
    testingQty: Prisma.Decimal | number;
  }>,
): number {
  let total = 0;
  for (const r of readings) {
    total += netSale(
      toNumber(r.openingMeter),
      r.closingMeter == null ? null : toNumber(r.closingMeter),
      toNumber(r.testingQty),
    );
  }
  return round2(total);
}

type DbLike = ReturnType<typeof getDb> | Prisma.TransactionClient;

async function computeCurrentBookStock(db: DbLike, tankId: string, openingStockLitres: number) {
  const [deliveriesAgg, readings] = await Promise.all([
    db.fuelDelivery.aggregate({
      where: { tankId },
      _sum: { qtyLitres: true },
    }),
    db.nozzleShiftReading.findMany({
      where: {
        tankId,
        closingMeter: { not: null },
      },
      select: {
        openingMeter: true,
        closingMeter: true,
        testingQty: true,
        shiftInstance: { select: { businessDate: true } },
      },
    }),
  ]);

  const totalDeliveredLitres = round2(toNumber(deliveriesAgg._sum.qtyLitres));
  const totalNetSoldLitres = sumNetSoldFromReadings(readings);
  const totalTestingLitres = round2(
    readings.reduce((sum, r) => sum + toNumber(r.testingQty), 0),
  );
  const distinctDays = new Set(
    readings.map((r) => r.shiftInstance.businessDate.toISOString().slice(0, 10)),
  ).size;
  const avgDailyLitres = distinctDays > 0 ? round2(totalNetSoldLitres / distinctDays) : 0;

  const bookStockLitres = computeTankBookStock(
    openingStockLitres,
    totalDeliveredLitres,
    totalNetSoldLitres,
  );

  return {
    totalDeliveredLitres,
    totalNetSoldLitres,
    totalTestingLitres,
    avgDailyLitres,
    bookStockLitres,
  };
}

function enrichTankMetrics(
  capacity: number,
  minAlert: number,
  stock: Awaited<ReturnType<typeof computeCurrentBookStock>>,
) {
  const availableLitres = round2(tankAvailable(capacity, stock.bookStockLitres));
  const pct = round2(fillPercent(capacity, stock.bookStockLitres));
  const rawDays = daysOfStock(stock.bookStockLitres, stock.avgDailyLitres);
  const estDaysRemaining = Number.isFinite(rawDays) ? round2(rawDays) : null;
  const priority: RefillPriority = refillPriority(
    stock.bookStockLitres,
    minAlert,
    rawDays,
  );
  const recommendedRefillLitres = recommendedRefill(capacity, stock.bookStockLitres);
  const isLowStock = stock.bookStockLitres <= minAlert;

  return {
    totalDeliveredLitres: stock.totalDeliveredLitres,
    totalNetSoldLitres: stock.totalNetSoldLitres,
    totalTestingLitres: stock.totalTestingLitres,
    avgDailyLitres: stock.avgDailyLitres,
    bookStockLitres: stock.bookStockLitres,
    availableLitres,
    fillPercent: pct,
    estDaysRemaining,
    priority,
    recommendedRefillLitres,
    isLowStock,
  };
}

export async function listTanks(ctx: AuthContext) {
  assertPermission(ctx, "stock:read");
  const db = getDb();

  const tanks = await db.tank.findMany({
    where: { stationId: ctx.stationId },
    orderBy: { code: "asc" },
    include: {
      deliveries: {
        orderBy: { deliveryDate: "desc" },
        take: 1,
        select: { id: true, deliveryDate: true, qtyLitres: true, invoiceNo: true },
      },
      dips: {
        orderBy: { recordedAt: "desc" },
        take: 1,
        select: {
          id: true,
          businessDate: true,
          physicalDipLitres: true,
          bookStockLitres: true,
          variationLitres: true,
          recordedAt: true,
        },
      },
    },
  });

  const results = await Promise.all(
    tanks.map(async (tank) => {
      const opening = toNumber(tank.openingStockLitres);
      const capacity = toNumber(tank.capacityLitres);
      const minAlert = toNumber(tank.minAlertLitres);
      const stock = await computeCurrentBookStock(db, tank.id, opening);

      return {
        id: tank.id,
        stationId: tank.stationId,
        code: tank.code,
        name: tank.name,
        fuelType: tank.fuelType,
        capacityLitres: capacity,
        openingStockLitres: opening,
        minAlertLitres: minAlert,
        lastDeliveryDate: tank.lastDeliveryDate,
        ...enrichTankMetrics(capacity, minAlert, stock),
        latestDelivery: tank.deliveries[0] ?? null,
        latestDip: tank.dips[0] ?? null,
      };
    }),
  );

  return results;
}

const PRIORITY_RANK: Readonly<Record<RefillPriority, number>> = {
  Critical: 0,
  High: 1,
  Medium: 2,
  Low: 3,
};

export async function getStockOverview(ctx: AuthContext) {
  const tanks = await listTanks(ctx);

  const totalCapacityLitres = round2(
    tanks.reduce((sum, t) => sum + t.capacityLitres, 0),
  );
  const totalBookStockLitres = round2(
    tanks.reduce((sum, t) => sum + t.bookStockLitres, 0),
  );
  const totalFreeCapacityLitres = round2(
    tanks.reduce((sum, t) => sum + t.availableLitres, 0),
  );
  const lowStockCount = tanks.filter((t) => t.isLowStock).length;

  const lowest = tanks.reduce<(typeof tanks)[number] | null>(
    (min, t) => (min === null || t.bookStockLitres < min.bookStockLitres ? t : min),
    null,
  );

  const refillQueue = [...tanks].sort((a, b) => {
    const rankDiff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
    if (rankDiff !== 0) return rankDiff;
    const daysA = a.estDaysRemaining ?? Number.POSITIVE_INFINITY;
    const daysB = b.estDaysRemaining ?? Number.POSITIVE_INFINITY;
    return daysA - daysB;
  });

  return {
    summary: {
      tankCount: tanks.length,
      totalCapacityLitres,
      totalBookStockLitres,
      totalFreeCapacityLitres,
      overallFillPercent: round2(
        fillPercent(totalCapacityLitres, totalBookStockLitres),
      ),
      lowStockCount,
      lowestStockTank: lowest
        ? {
            id: lowest.id,
            code: lowest.code,
            name: lowest.name,
            fuelType: lowest.fuelType,
            bookStockLitres: lowest.bookStockLitres,
            estDaysRemaining: lowest.estDaysRemaining,
          }
        : null,
    },
    tanks,
    refillQueue,
  };
}

export async function getTankById(ctx: AuthContext, tankId: string) {
  assertPermission(ctx, "stock:read");
  const db = getDb();

  const tank = await db.tank.findUnique({
    where: { id: tankId },
    include: {
      deliveries: {
        orderBy: [{ deliveryDate: "desc" }, { createdAt: "desc" }],
        take: 25,
        include: {
          supplier: { select: { id: true, name: true } },
        },
      },
      dips: {
        orderBy: [{ businessDate: "desc" }, { recordedAt: "desc" }],
        take: 25,
        include: {
          recordedBy: { select: { id: true, fullName: true } },
        },
      },
    },
  });

  if (!tank) {
    throw new NotFoundError("Tank not found.");
  }
  assertSameStation(ctx, tank.stationId);

  const opening = toNumber(tank.openingStockLitres);
  const capacity = toNumber(tank.capacityLitres);
  const minAlert = toNumber(tank.minAlertLitres);
  const stock = await computeCurrentBookStock(db, tank.id, opening);

  return {
    id: tank.id,
    stationId: tank.stationId,
    code: tank.code,
    name: tank.name,
    fuelType: tank.fuelType,
    capacityLitres: capacity,
    openingStockLitres: opening,
    minAlertLitres: minAlert,
    lastDeliveryDate: tank.lastDeliveryDate,
    ...enrichTankMetrics(capacity, minAlert, stock),
    deliveries: tank.deliveries,
    dips: tank.dips,
  };
}

export async function updateTankAlertThreshold(
  ctx: AuthContext,
  tankId: string,
  input: UpdateTankAlertInput,
) {
  assertPermission(ctx, "stock:deliveries");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const tank = await tx.tank.findUnique({ where: { id: tankId } });
    if (!tank) {
      throw new NotFoundError("Tank not found.");
    }
    assertSameStation(ctx, tank.stationId);

    const nextName = input.name ?? tank.name;
    const nextCapacity = input.capacityLitres ?? toNumber(tank.capacityLitres);
    const nextOpening = input.openingStockLitres ?? toNumber(tank.openingStockLitres);
    const nextMinAlert = input.minAlertLitres ?? toNumber(tank.minAlertLitres);

    if (nextMinAlert > nextCapacity) {
      throw new ValidationError(
        `Minimum alert threshold (${nextMinAlert} L) cannot exceed tank capacity (${nextCapacity} L).`,
      );
    }

    const updated = await tx.tank.update({
      where: { id: tank.id },
      data: {
        ...(input.name !== undefined ? { name: nextName } : {}),
        ...(input.capacityLitres !== undefined
          ? { capacityLitres: new Prisma.Decimal(nextCapacity) }
          : {}),
        ...(input.openingStockLitres !== undefined
          ? { openingStockLitres: new Prisma.Decimal(nextOpening) }
          : {}),
        ...(input.minAlertLitres !== undefined
          ? { minAlertLitres: new Prisma.Decimal(nextMinAlert) }
          : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "tank.updated",
        entityType: "Tank",
        entityId: tank.id,
        beforeState: {
          name: tank.name,
          capacityLitres: toNumber(tank.capacityLitres),
          openingStockLitres: toNumber(tank.openingStockLitres),
          minAlertLitres: toNumber(tank.minAlertLitres),
        },
        afterState: {
          name: nextName,
          capacityLitres: nextCapacity,
          openingStockLitres: nextOpening,
          minAlertLitres: nextMinAlert,
        },
      },
    });

    return {
      id: updated.id,
      code: updated.code,
      name: updated.name,
      capacityLitres: toNumber(updated.capacityLitres),
      openingStockLitres: toNumber(updated.openingStockLitres),
      minAlertLitres: toNumber(updated.minAlertLitres),
    };
  });
}

export async function createFuelDelivery(
  ctx: AuthContext,
  input: CreateFuelDeliveryInput,
) {
  assertPermission(ctx, "stock:deliveries");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const [tank, supplier] = await Promise.all([
      tx.tank.findUnique({ where: { id: input.tankId } }),
      tx.supplier.findUnique({ where: { id: input.supplierId } }),
    ]);

    if (!tank) {
      throw new NotFoundError("Tank not found.");
    }
    assertSameStation(ctx, tank.stationId);

    if (!supplier) {
      throw new NotFoundError("Supplier not found.");
    }
    assertSameStation(ctx, supplier.stationId);

    const capacity = toNumber(tank.capacityLitres);
    const opening = toNumber(tank.openingStockLitres);
    const stock = await computeCurrentBookStock(tx, tank.id, opening);

    if (!input.forceOverfill && !deliveryFits(capacity, stock.bookStockLitres, input.qtyLitres)) {
      throw new ConflictError(
        `Delivery of ${input.qtyLitres} L would overfill tank ${tank.name} (book stock ${stock.bookStockLitres} L / capacity ${capacity} L). Set forceOverfill to override.`,
      );
    }

    const totalAmount = round2(input.qtyLitres * input.rate);
    const paidAmount = round2(input.paidAmount);
    if (paidAmount > totalAmount) {
      throw new ValidationError("paidAmount cannot exceed totalAmount.");
    }

    const status =
      paidAmount >= totalAmount ? "PAID" : paidAmount > 0 ? "PARTIAL" : "PENDING";
    const deliveryDate = parseDateOnly(input.deliveryDate);

    const delivery = await tx.fuelDelivery.create({
      data: {
        tankId: tank.id,
        supplierId: supplier.id,
        deliveryDate,
        tankerNo: input.tankerNo,
        invoiceNo: input.invoiceNo,
        qtyLitres: new Prisma.Decimal(input.qtyLitres),
        rate: new Prisma.Decimal(input.rate),
        totalAmount: new Prisma.Decimal(totalAmount),
        paidAmount: new Prisma.Decimal(paidAmount),
        status,
        stockBefore: new Prisma.Decimal(stock.bookStockLitres),
        invoicePhotoUrl: input.invoicePhotoUrl ?? null,
        forceOverfill: input.forceOverfill,
        notes: input.notes ?? null,
      },
    });

    await tx.tank.update({
      where: { id: tank.id },
      data: { lastDeliveryDate: deliveryDate },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "stock.delivery_created",
        entityType: "FuelDelivery",
        entityId: delivery.id,
        afterState: {
          tankId: tank.id,
          tankCode: tank.code,
          supplierId: supplier.id,
          invoiceNo: input.invoiceNo,
          tankerNo: input.tankerNo,
          qtyLitres: input.qtyLitres,
          totalAmount,
          stockBefore: stock.bookStockLitres,
          forceOverfill: input.forceOverfill,
        },
      },
    });

    return {
      ...delivery,
      qtyLitres: toNumber(delivery.qtyLitres),
      rate: toNumber(delivery.rate),
      totalAmount: toNumber(delivery.totalAmount),
      paidAmount: toNumber(delivery.paidAmount),
      stockBefore: delivery.stockBefore == null ? null : toNumber(delivery.stockBefore),
    };
  });
}

export async function recordTankDip(ctx: AuthContext, input: CreateTankDipInput) {
  assertPermission(ctx, "stock:dips");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const tank = await tx.tank.findUnique({ where: { id: input.tankId } });
    if (!tank) {
      throw new NotFoundError("Tank not found.");
    }
    assertSameStation(ctx, tank.stationId);

    const opening = toNumber(tank.openingStockLitres);
    const stock = await computeCurrentBookStock(tx, tank.id, opening);
    const variationLitres = round2(
      stockVariation(input.physicalDipLitres, stock.bookStockLitres),
    );

    const dip = await tx.tankDip.create({
      data: {
        tankId: tank.id,
        businessDate: parseDateOnly(input.businessDate),
        physicalDipLitres: new Prisma.Decimal(input.physicalDipLitres),
        bookStockLitres: new Prisma.Decimal(stock.bookStockLitres),
        variationLitres: new Prisma.Decimal(variationLitres),
        recordedById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "stock.dip_recorded",
        entityType: "TankDip",
        entityId: dip.id,
        afterState: {
          tankId: tank.id,
          tankCode: tank.code,
          businessDate: input.businessDate,
          physicalDipLitres: input.physicalDipLitres,
          bookStockLitres: stock.bookStockLitres,
          variationLitres,
        },
      },
    });

    return {
      ...dip,
      physicalDipLitres: toNumber(dip.physicalDipLitres),
      bookStockLitres: toNumber(dip.bookStockLitres),
      variationLitres: toNumber(dip.variationLitres),
    };
  });
}

export async function listFuelPrices(ctx: AuthContext) {
  assertPermission(ctx, "stock:read");
  const db = getDb();

  const prices = await db.fuelPrice.findMany({
    where: { stationId: ctx.stationId },
    orderBy: [{ fuelType: "asc" }, { effectiveFrom: "desc" }],
    take: 50,
  });

  return prices.map((p) => ({
    ...p,
    ratePerUnit: toNumber(p.ratePerUnit),
  }));
}

export async function createFuelPrice(
  ctx: AuthContext,
  input: CreateFuelPriceInput,
) {
  assertPermission(ctx, "settings:write");
  const db = getDb();

  const effectiveFrom = input.effectiveFrom.includes("T")
    ? new Date(input.effectiveFrom)
    : parseDateOnly(input.effectiveFrom);

  return db.$transaction(async (tx) => {
    const price = await tx.fuelPrice.create({
      data: {
        stationId: ctx.stationId,
        fuelType: input.fuelType,
        unit: input.unit,
        ratePerUnit: new Prisma.Decimal(input.ratePerUnit),
        effectiveFrom,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "fuel_price.created",
        entityType: "FuelPrice",
        entityId: price.id,
        afterState: {
          fuelType: input.fuelType,
          unit: input.unit,
          ratePerUnit: input.ratePerUnit,
          effectiveFrom: effectiveFrom.toISOString(),
        },
      },
    });

    return {
      ...price,
      ratePerUnit: toNumber(price.ratePerUnit),
    };
  });
}

