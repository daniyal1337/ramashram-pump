import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  hasPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import {
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import { caBalance, grossSale, netSale, saleValue } from "@/lib/domain/calc";
import type {
  AddFuelTestingInput,
  CloseDayInput,
  MeterCorrectionInput,
  SalesOverviewQueryInput,
  SaveClosingMeterInput,
  UpdateCaSettlementInput,
} from "./sales.schema";

function toNumber(val: Prisma.Decimal | number | null | undefined): number {
  if (val == null) return 0;
  return Number(val);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function todayDateOnly(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface WorkflowStepStatus {
  status: "COMPLETED" | "PENDING";
}

export interface SalesOverviewResult {
  shift: {
    id: string | null;
    businessDate: string;
    shiftNumber: number;
    status: string;
  };
  workflowSteps: {
    addStock: WorkflowStepStatus;
    assignCa: WorkflowStepStatus;
    cashDeposit: WorkflowStepStatus;
    closingSale: WorkflowStepStatus;
    confirmMeters: WorkflowStepStatus;
    generateReport: WorkflowStepStatus;
  };
  kpis: {
    shiftSalesAmount: number;
    shiftSalesLitres: number;
    metersConfirmed: number;
    activeMeters: number;
    metersEntered: number;
    nonCashTotal: number;
    cashExpected: number;
    testingLitres: number;
    testingEntriesCount: number;
  };
  meterClosing: Array<{
    readingId: string | null;
    nozzleId: string;
    displayCode: string;
    pumpId: string;
    unitLabel: string;
    fuelType: string;
    assignedCa: { id: string; name: string; empCode: string } | null;
    openingMeter: number;
    closingMeter: number | null;
    testingQty: number;
    grossLitres: number;
    netLitres: number;
    rate: number;
    amount: number;
    confirmedAt: string | null;
    confirmedById: string | null;
    canConfirm: boolean;
  }>;
  caAccounting: Array<{
    ca: { id: string; name: string; empCode: string };
    litres: number;
    totalSale: number;
    upiAmount: number;
    cardAmount: number;
    creditAmount: number;
    depositedAmount: number;
    balance: number;
    status: "DUE" | "SETTLED";
  }>;
  testingEntries: Array<{
    id: string;
    shiftNumber: number;
    nozzleId: string;
    displayCode: string;
    caName: string | null;
    qty: number;
    reason: string;
    authorizedBy: string;
    createdAt: string;
  }>;
  cashierSummary: {
    totalFuelSales: number;
    upiCollections: number;
    cardCollections: number;
    creditSales: number;
    cashReceivedConfirmed: number;
    cashExpensesPaid: number;
    bankDeposits: number;
    expectedDrawerBalance: number;
    pendingDepositsCount: number;
  };
  finalChecklist: {
    activeMetersEntered: number;
    activeMetersConfirmed: number;
    activeMetersTotal: number;
    pendingCaDeposits: number;
    cashDrawerReconciled: boolean;
    testingEntriesCount: number;
    testingLitres: number;
    creditSalesTotal: number;
    dailyExpensesTotal: number;
    isDayClosed: boolean;
  };
}

/**
 * Resolve an existing ShiftInstance or create one lazily inside a transaction/write path.
 */
async function ensureShiftInstance(
  tx: Prisma.TransactionClient,
  stationId: string,
  businessDateStr: string,
  shiftNumber: number,
) {
  const businessDate = parseDateOnly(businessDateStr);
  const existing = await tx.shiftInstance.findUnique({
    where: {
      stationId_businessDate_shiftNumber: {
        stationId,
        businessDate,
        shiftNumber,
      },
    },
  });
  if (existing) return existing;

  return tx.shiftInstance.create({
    data: {
      stationId,
      businessDate,
      shiftNumber,
      shiftCode: `S${shiftNumber}`,
      status: "OPEN",
    },
  });
}

async function getLatestFuelRateMap(
  stationId: string,
): Promise<Map<string, number>> {
  const prices = await getDb().fuelPrice.findMany({
    where: { stationId },
    orderBy: { effectiveFrom: "desc" },
  });
  const map = new Map<string, number>();
  for (const p of prices) {
    if (!map.has(p.fuelType)) {
      map.set(p.fuelType, toNumber(p.ratePerUnit));
    }
  }
  return map;
}

export async function getSalesOverview(
  ctx: AuthContext,
  query: SalesOverviewQueryInput,
): Promise<SalesOverviewResult> {
  assertPermission(ctx, "sales:read");

  const db = getDb();
  const businessDateStr = query.businessDate ?? todayDateOnly();
  const businessDate = parseDateOnly(businessDateStr);
  const shiftNumber = query.shiftNumber ?? 1;

  const [shift, dayShifts, nozzles, rateMap, deliveriesToday, expensesToday, drawerEntriesToday, dailySheet] =
    await Promise.all([
      db.shiftInstance.findUnique({
        where: {
          stationId_businessDate_shiftNumber: {
            stationId: ctx.stationId,
            businessDate,
            shiftNumber,
          },
        },
        include: {
          assignments: {
            where: { status: { in: ["ACTIVE", "COMPLETED"] } },
            include: { ca: { select: { id: true, name: true, empCode: true } } },
            orderBy: { startAt: "desc" },
          },
          readings: {
            include: {
              assignment: {
                include: { ca: { select: { id: true, name: true, empCode: true } } },
              },
            },
          },
          fuelTestings: {
            include: {
              nozzle: { select: { id: true, displayCode: true } },
              authorizedBy: { select: { id: true, fullName: true } },
              reading: {
                include: {
                  assignment: {
                    include: { ca: { select: { id: true, name: true } } },
                  },
                },
              },
            },
            orderBy: { createdAt: "desc" },
          },
          caSettlements: {
            include: { ca: { select: { id: true, name: true, empCode: true } } },
          },
          caDeposits: true,
        },
      }),
      db.shiftInstance.findMany({
        where: { stationId: ctx.stationId, businessDate },
        include: {
          readings: true,
          caSettlements: true,
          caDeposits: true,
          creditTxns: { where: { txType: "SALE" } },
        },
      }),
      db.nozzle.findMany({
        where: { isActive: true, pump: { stationId: ctx.stationId } },
        include: { pump: { select: { id: true, number: true, unitLabel: true } } },
        orderBy: [{ pump: { number: "asc" } }, { slot: "asc" }],
      }),
      getLatestFuelRateMap(ctx.stationId),
      db.fuelDelivery.count({
        where: {
          deliveryDate: businessDate,
          tank: { stationId: ctx.stationId },
        },
      }),
      db.expense.findMany({
        where: { stationId: ctx.stationId, businessDate },
      }),
      db.cashDrawerEntry.findMany({
        where: { stationId: ctx.stationId, businessDate },
      }),
      db.dailySheet.findUnique({
        where: {
          stationId_businessDate: {
            stationId: ctx.stationId,
            businessDate,
          },
        },
      }),
    ]);

  // Build maps for active shift
  const assignmentByNozzle = new Map<
    string,
    { id: string; ca: { id: string; name: string; empCode: string } }
  >();
  if (shift) {
    for (const a of shift.assignments) {
      if (!assignmentByNozzle.has(a.nozzleId)) {
        assignmentByNozzle.set(a.nozzleId, { id: a.id, ca: a.ca });
      }
    }
  }

  const readingByNozzle = new Map<string, (typeof shift extends null ? never : NonNullable<typeof shift>["readings"][number])>();
  if (shift) {
    for (const r of shift.readings) {
      const existing = readingByNozzle.get(r.nozzleId);
      if (!existing || r.updatedAt > existing.updatedAt) {
        readingByNozzle.set(r.nozzleId, r);
      }
    }
  }

  const canConfirmAny =
    hasPermission(ctx.role, "sales:settlement_edit") ||
    hasPermission(ctx.role, "sales:meter_override");

  let shiftSalesAmount = 0;
  let shiftSalesLitres = 0;
  let metersConfirmed = 0;
  let metersEntered = 0;

  const meterClosing = nozzles.map((n) => {
    const r = readingByNozzle.get(n.id);
    const assigned = r?.assignment?.ca ?? assignmentByNozzle.get(n.id)?.ca ?? null;
    const openingMeter = r ? toNumber(r.openingMeter) : 0;
    const closingMeter = r && r.closingMeter !== null ? toNumber(r.closingMeter) : null;
    const testingQty = r ? toNumber(r.testingQty) : 0;
    const rate = r ? toNumber(r.rate) : (rateMap.get(n.fuelType) ?? 0);

    const gross = grossSale(openingMeter, closingMeter);
    const net = netSale(openingMeter, closingMeter, testingQty);
    const amount = saleValue(net, rate);

    if (closingMeter !== null) metersEntered += 1;
    if (r?.confirmedAt) metersConfirmed += 1;

    shiftSalesLitres += net;
    shiftSalesAmount += amount;

    return {
      readingId: r?.id ?? null,
      nozzleId: n.id,
      displayCode: n.displayCode,
      pumpId: n.pump.id,
      unitLabel: n.pump.unitLabel,
      fuelType: n.fuelType,
      assignedCa: assigned,
      openingMeter: round3(openingMeter),
      closingMeter: closingMeter !== null ? round3(closingMeter) : null,
      testingQty: round3(testingQty),
      grossLitres: round3(gross),
      netLitres: round3(net),
      rate: round2(rate),
      amount: round2(amount),
      confirmedAt: r?.confirmedAt ? r.confirmedAt.toISOString() : null,
      confirmedById: r?.confirmedById ?? null,
      canConfirm: canConfirmAny && closingMeter !== null && !r?.confirmedAt,
    };
  });

  // Per-CA accounting for the shift
  const caSalesMap = new Map<
    string,
    { ca: { id: string; name: string; empCode: string }; litres: number; totalSale: number }
  >();

  for (const m of meterClosing) {
    if (!m.assignedCa) continue;
    const existing = caSalesMap.get(m.assignedCa.id) ?? {
      ca: m.assignedCa,
      litres: 0,
      totalSale: 0,
    };
    existing.litres += m.netLitres;
    existing.totalSale += m.amount;
    caSalesMap.set(m.assignedCa.id, existing);
  }

  const settlementByCa = new Map<
    string,
    NonNullable<typeof shift>["caSettlements"][number]
  >();
  const depositByCa = new Map<string, number>();

  if (shift) {
    for (const s of shift.caSettlements) {
      settlementByCa.set(s.caId, s);
      if (!caSalesMap.has(s.caId)) {
        caSalesMap.set(s.caId, { ca: s.ca, litres: 0, totalSale: 0 });
      }
    }
    for (const d of shift.caDeposits) {
      if (d.status !== "REJECTED") {
        depositByCa.set(d.caId, (depositByCa.get(d.caId) ?? 0) + toNumber(d.amount));
      }
    }
  }

  let nonCashTotal = 0;
  const caAccounting = Array.from(caSalesMap.values()).map((entry) => {
    const settlement = settlementByCa.get(entry.ca.id);
    const upiAmount = settlement ? toNumber(settlement.upiAmount) : 0;
    const cardAmount = settlement ? toNumber(settlement.cardAmount) : 0;
    const creditAmount = settlement ? toNumber(settlement.creditAmount) : 0;
    const depositedAmount = round2(depositByCa.get(entry.ca.id) ?? 0);
    const balance = caBalance(round2(entry.totalSale), {
      cashDeposited: depositedAmount,
      upi: upiAmount,
      card: cardAmount,
      credit: creditAmount,
    });
    nonCashTotal += upiAmount + cardAmount + creditAmount;

    return {
      ca: entry.ca,
      litres: round3(entry.litres),
      totalSale: round2(entry.totalSale),
      upiAmount: round2(upiAmount),
      cardAmount: round2(cardAmount),
      creditAmount: round2(creditAmount),
      depositedAmount,
      balance,
      status: (balance <= 0.01 ? "SETTLED" : "DUE") as "DUE" | "SETTLED",
    };
  });

  const testingEntries = (shift?.fuelTestings ?? []).map((t) => ({
    id: t.id,
    shiftNumber,
    nozzleId: t.nozzleId,
    displayCode: t.nozzle.displayCode,
    caName: t.reading.assignment?.ca.name ?? null,
    qty: round3(toNumber(t.qty)),
    reason: t.reason,
    authorizedBy: t.authorizedBy.fullName,
    createdAt: t.createdAt.toISOString(),
  }));

  const testingLitres = round3(testingEntries.reduce((acc, t) => acc + t.qty, 0));
  const testingEntriesCount = testingEntries.length;

  // Cashier summary across ALL shifts for businessDate
  let totalFuelSales = 0;
  let upiCollections = 0;
  let cardCollections = 0;
  let creditSales = 0;
  let cashReceivedConfirmed = 0;
  let pendingDepositsCount = 0;

  for (const s of dayShifts) {
    for (const r of s.readings) {
      const net = netSale(
        toNumber(r.openingMeter),
        r.closingMeter !== null ? toNumber(r.closingMeter) : null,
        toNumber(r.testingQty),
      );
      totalFuelSales += saleValue(net, toNumber(r.rate));
    }
    for (const st of s.caSettlements) {
      upiCollections += toNumber(st.upiAmount);
      cardCollections += toNumber(st.cardAmount);
    }
    for (const ct of s.creditTxns) {
      creditSales += toNumber(ct.amount);
    }
    for (const d of s.caDeposits) {
      if (d.status === "CONFIRMED") {
        cashReceivedConfirmed += toNumber(d.amount);
      } else if (d.status === "PENDING") {
        pendingDepositsCount += 1;
      }
    }
  }

  let cashExpensesPaid = 0;
  let dailyExpensesTotal = 0;
  for (const e of expensesToday) {
    const amt = toNumber(e.amount);
    dailyExpensesTotal += amt;
    if (e.method === "CASH") cashExpensesPaid += amt;
  }

  let bankDeposits = 0;
  let drawerOpening = 0;
  let cashAdded = 0;
  let cashWithdrawn = 0;
  for (const de of drawerEntriesToday) {
    const amt = toNumber(de.amount);
    if (de.entryType === "OPENING") drawerOpening += amt;
    else if (de.entryType === "CASH_ADDED" || de.entryType === "TRANSFER_IN" || de.entryType === "CREDIT_CASH_PAYMENT") {
      cashAdded += amt;
    } else if (de.entryType === "BANK_DEPOSIT") bankDeposits += amt;
    else if (de.entryType === "WITHDRAWN" || de.entryType === "TRANSFER_OUT") {
      cashWithdrawn += amt;
    }
  }

  const expectedDrawerBalance = round2(
    drawerOpening + cashReceivedConfirmed + cashAdded - cashExpensesPaid - bankDeposits - cashWithdrawn,
  );

  const activeMeters = nozzles.length;
  const isDayClosed = Boolean(dailySheet?.locked) || (shift?.status === "CLOSED");

  const workflowSteps = {
    addStock: { status: (deliveriesToday > 0 ? "COMPLETED" : "PENDING") as "COMPLETED" | "PENDING" },
    assignCa: { status: ((shift?.assignments.length ?? 0) > 0 ? "COMPLETED" : "PENDING") as "COMPLETED" | "PENDING" },
    cashDeposit: {
      status: (
        (shift?.caDeposits.length ?? 0) > 0 && pendingDepositsCount === 0
          ? "COMPLETED"
          : "PENDING"
      ) as "COMPLETED" | "PENDING",
    },
    closingSale: {
      status: (activeMeters > 0 && metersEntered >= activeMeters ? "COMPLETED" : "PENDING") as "COMPLETED" | "PENDING",
    },
    confirmMeters: {
      status: (activeMeters > 0 && metersConfirmed >= activeMeters ? "COMPLETED" : "PENDING") as "COMPLETED" | "PENDING",
    },
    generateReport: { status: (isDayClosed ? "COMPLETED" : "PENDING") as "COMPLETED" | "PENDING" },
  };

  return {
    shift: {
      id: shift?.id ?? null,
      businessDate: businessDateStr,
      shiftNumber,
      status: shift?.status ?? "OPEN",
    },
    workflowSteps,
    kpis: {
      shiftSalesAmount: round2(shiftSalesAmount),
      shiftSalesLitres: round3(shiftSalesLitres),
      metersConfirmed,
      activeMeters,
      metersEntered,
      nonCashTotal: round2(nonCashTotal),
      cashExpected: round2(Math.max(0, shiftSalesAmount - nonCashTotal)),
      testingLitres,
      testingEntriesCount,
    },
    meterClosing,
    caAccounting,
    testingEntries,
    cashierSummary: {
      totalFuelSales: round2(totalFuelSales),
      upiCollections: round2(upiCollections),
      cardCollections: round2(cardCollections),
      creditSales: round2(creditSales),
      cashReceivedConfirmed: round2(cashReceivedConfirmed),
      cashExpensesPaid: round2(cashExpensesPaid),
      bankDeposits: round2(bankDeposits),
      expectedDrawerBalance,
      pendingDepositsCount,
    },
    finalChecklist: {
      activeMetersEntered: metersEntered,
      activeMetersConfirmed: metersConfirmed,
      activeMetersTotal: activeMeters,
      pendingCaDeposits: pendingDepositsCount,
      cashDrawerReconciled: pendingDepositsCount === 0,
      testingEntriesCount,
      testingLitres,
      creditSalesTotal: round2(creditSales),
      dailyExpensesTotal: round2(dailyExpensesTotal),
      isDayClosed,
    },
  };
}

export async function saveClosingMeter(
  ctx: AuthContext,
  nozzleId: string,
  input: SaveClosingMeterInput,
) {
  const canSubmitOwn = hasPermission(ctx.role, "sales:submit_own_meter");
  const canOverride = hasPermission(ctx.role, "sales:meter_override");
  if (!canSubmitOwn && !canOverride) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission 'sales:submit_own_meter' or 'sales:meter_override'.`,
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const nozzle = await tx.nozzle.findFirst({
      where: { id: nozzleId, pump: { stationId: ctx.stationId } },
      include: { pump: true },
    });
    if (!nozzle) {
      throw new NotFoundError("Nozzle not found.");
    }

    const shift = await ensureShiftInstance(
      tx,
      ctx.stationId,
      input.businessDate,
      input.shiftNumber,
    );

    if (shift.status === "CLOSED" && !canOverride) {
      throw new ForbiddenError("Shift is closed. Only managers/owners can modify meters.");
    }

    // Check CA self-scoping if user does not have override permission
    const assignment = await tx.pumpAssignment.findFirst({
      where: {
        shiftInstanceId: shift.id,
        nozzleId: nozzle.id,
        status: { in: ["ACTIVE", "COMPLETED"] },
      },
      orderBy: { startAt: "desc" },
    });

    if (!canOverride) {
      if (!ctx.employeeId || !assignment || assignment.caId !== ctx.employeeId) {
        throw new ForbiddenError("You can only submit meter readings for your assigned nozzle.");
      }
    }

    let existingReading = input.readingId
      ? await tx.nozzleShiftReading.findFirst({
          where: { id: input.readingId, nozzleId: nozzle.id, shiftInstanceId: shift.id },
        })
      : await tx.nozzleShiftReading.findFirst({
          where: {
            shiftInstanceId: shift.id,
            nozzleId: nozzle.id,
            ...(assignment ? { assignmentId: assignment.id } : {}),
          },
          orderBy: { updatedAt: "desc" },
        });

    const latestPrice = await tx.fuelPrice.findFirst({
      where: { stationId: ctx.stationId, fuelType: nozzle.fuelType },
      orderBy: { effectiveFrom: "desc" },
    });
    const rate = existingReading
      ? toNumber(existingReading.rate)
      : latestPrice
        ? toNumber(latestPrice.ratePerUnit)
        : 0;

    const openingMeter =
      existingReading !== null
        ? toNumber(existingReading.openingMeter)
        : (input.openingMeter ?? 0);
    const testingQty = existingReading ? toNumber(existingReading.testingQty) : 0;

    if (input.closingMeter < openingMeter) {
      throw new ValidationError(
        `closingMeter (${input.closingMeter}) cannot be less than openingMeter (${openingMeter}).`,
      );
    }

    const beforeState = existingReading
      ? {
          openingMeter: toNumber(existingReading.openingMeter),
          closingMeter:
            existingReading.closingMeter !== null
              ? toNumber(existingReading.closingMeter)
              : null,
          testingQty,
          rate,
        }
      : null;

    if (existingReading) {
      existingReading = await tx.nozzleShiftReading.update({
        where: { id: existingReading.id },
        data: {
          closingMeter: new Prisma.Decimal(input.closingMeter),
          version: { increment: 1 },
        },
      });
    } else {
      existingReading = await tx.nozzleShiftReading.create({
        data: {
          shiftInstanceId: shift.id,
          assignmentId: assignment?.id ?? null,
          nozzleId: nozzle.id,
          tankId: nozzle.tankId,
          openingMeter: new Prisma.Decimal(openingMeter),
          closingMeter: new Prisma.Decimal(input.closingMeter),
          testingQty: new Prisma.Decimal(0),
          rate: new Prisma.Decimal(rate),
        },
      });
    }

    const grossLitres = round3(grossSale(openingMeter, input.closingMeter));
    const netLitres = round3(netSale(openingMeter, input.closingMeter, testingQty));
    const amount = round2(saleValue(netLitres, rate));

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "NozzleShiftReading",
        entityId: existingReading.id,
        action: beforeState ? "METER_CLOSING_UPDATED" : "METER_CLOSING_CREATED",
        beforeState: beforeState ?? Prisma.JsonNull,
        afterState: {
          openingMeter,
          closingMeter: input.closingMeter,
          testingQty,
          grossLitres,
          netLitres,
          rate,
          amount,
        },
      },
    });

    return {
      readingId: existingReading.id,
      nozzleId: nozzle.id,
      shiftInstanceId: shift.id,
      openingMeter: round3(openingMeter),
      closingMeter: round3(input.closingMeter),
      testingQty: round3(testingQty),
      grossLitres,
      netLitres,
      rate: round2(rate),
      amount,
    };
  });
}

export async function confirmMeterReading(
  ctx: AuthContext,
  readingId: string,
) {
  const canConfirm =
    hasPermission(ctx.role, "sales:settlement_edit") ||
    hasPermission(ctx.role, "sales:meter_override");
  if (!canConfirm) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission 'sales:settlement_edit' or 'sales:meter_override'.`,
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const reading = await tx.nozzleShiftReading.findFirst({
      where: {
        id: readingId,
        shiftInstance: { stationId: ctx.stationId },
      },
    });
    if (!reading) {
      throw new NotFoundError("Meter reading not found.");
    }
    if (reading.closingMeter === null) {
      throw new ValidationError("Cannot confirm a meter reading before closingMeter is entered.");
    }

    const now = new Date();
    const updated = await tx.nozzleShiftReading.update({
      where: { id: reading.id },
      data: {
        confirmedById: ctx.userId,
        confirmedAt: now,
        version: { increment: 1 },
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "NozzleShiftReading",
        entityId: reading.id,
        action: "METER_READING_CONFIRMED",
        beforeState: {
          confirmedById: reading.confirmedById,
          confirmedAt: reading.confirmedAt?.toISOString() ?? null,
        },
        afterState: {
          confirmedById: ctx.userId,
          confirmedAt: now.toISOString(),
        },
      },
    });

    return {
      readingId: updated.id,
      confirmedById: updated.confirmedById,
      confirmedAt: updated.confirmedAt?.toISOString() ?? null,
    };
  });
}

export async function correctMeterReading(
  ctx: AuthContext,
  readingId: string,
  input: MeterCorrectionInput,
) {
  assertPermission(ctx, "sales:meter_override");

  const db = getDb();

  return db.$transaction(async (tx) => {
    const reading = await tx.nozzleShiftReading.findFirst({
      where: {
        id: readingId,
        shiftInstance: { stationId: ctx.stationId },
      },
    });
    if (!reading) {
      throw new NotFoundError("Meter reading not found.");
    }

    const oldValue =
      input.field === "OPENING"
        ? toNumber(reading.openingMeter)
        : reading.closingMeter !== null
          ? toNumber(reading.closingMeter)
          : null;

    const nextOpening =
      input.field === "OPENING" ? input.newValue : toNumber(reading.openingMeter);
    const nextClosing =
      input.field === "CLOSING"
        ? input.newValue
        : reading.closingMeter !== null
          ? toNumber(reading.closingMeter)
          : null;

    if (nextClosing !== null && nextClosing < nextOpening) {
      throw new ValidationError(
        `Resulting closingMeter (${nextClosing}) cannot be less than openingMeter (${nextOpening}).`,
      );
    }

    const updated = await tx.nozzleShiftReading.update({
      where: { id: reading.id },
      data: {
        ...(input.field === "OPENING"
          ? { openingMeter: new Prisma.Decimal(input.newValue) }
          : { closingMeter: new Prisma.Decimal(input.newValue) }),
        version: { increment: 1 },
      },
    });

    const correction = await tx.meterCorrection.create({
      data: {
        readingId: reading.id,
        field: input.field,
        oldValue: oldValue !== null ? new Prisma.Decimal(oldValue) : null,
        newValue: new Prisma.Decimal(input.newValue),
        reason: input.reason,
        authorizedById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "NozzleShiftReading",
        entityId: reading.id,
        action: "METER_CORRECTION",
        reason: input.reason,
        beforeState: { field: input.field, value: oldValue },
        afterState: { field: input.field, value: input.newValue, correctionId: correction.id },
      },
    });

    const grossLitres = round3(grossSale(nextOpening, nextClosing));
    const netLitres = round3(netSale(nextOpening, nextClosing, toNumber(updated.testingQty)));
    const rate = toNumber(updated.rate);

    return {
      readingId: updated.id,
      correctionId: correction.id,
      field: input.field,
      oldValue,
      newValue: input.newValue,
      reason: input.reason,
      grossLitres,
      netLitres,
      amount: round2(saleValue(netLitres, rate)),
    };
  });
}

export async function addFuelTesting(
  ctx: AuthContext,
  input: AddFuelTestingInput,
) {
  assertPermission(ctx, "sales:testing");

  const db = getDb();

  return db.$transaction(async (tx) => {
    const nozzle = await tx.nozzle.findFirst({
      where: { id: input.nozzleId, pump: { stationId: ctx.stationId } },
    });
    if (!nozzle) {
      throw new NotFoundError("Nozzle not found.");
    }

    const shift = await ensureShiftInstance(
      tx,
      ctx.stationId,
      input.businessDate,
      input.shiftNumber,
    );

    let reading = await tx.nozzleShiftReading.findFirst({
      where: { shiftInstanceId: shift.id, nozzleId: nozzle.id },
      orderBy: { updatedAt: "desc" },
    });

    if (!reading) {
      const latestPrice = await tx.fuelPrice.findFirst({
        where: { stationId: ctx.stationId, fuelType: nozzle.fuelType },
        orderBy: { effectiveFrom: "desc" },
      });
      reading = await tx.nozzleShiftReading.create({
        data: {
          shiftInstanceId: shift.id,
          nozzleId: nozzle.id,
          tankId: nozzle.tankId,
          openingMeter: new Prisma.Decimal(0),
          testingQty: new Prisma.Decimal(0),
          rate: new Prisma.Decimal(latestPrice ? toNumber(latestPrice.ratePerUnit) : 0),
        },
      });
    }

    const prevTestingQty = toNumber(reading.testingQty);
    const nextTestingQty = round3(prevTestingQty + input.qty);

    const testing = await tx.fuelTesting.create({
      data: {
        readingId: reading.id,
        nozzleId: nozzle.id,
        shiftInstanceId: shift.id,
        qty: new Prisma.Decimal(input.qty),
        reason: input.reason,
        authorizedById: ctx.userId,
      },
    });

    await tx.nozzleShiftReading.update({
      where: { id: reading.id },
      data: {
        testingQty: new Prisma.Decimal(nextTestingQty),
        version: { increment: 1 },
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "FuelTesting",
        entityId: testing.id,
        action: "FUEL_TESTING_ADDED",
        reason: input.reason,
        beforeState: { readingId: reading.id, testingQty: prevTestingQty },
        afterState: {
          readingId: reading.id,
          nozzleId: nozzle.id,
          addedQty: input.qty,
          testingQty: nextTestingQty,
        },
      },
    });

    return {
      id: testing.id,
      readingId: reading.id,
      nozzleId: nozzle.id,
      shiftInstanceId: shift.id,
      qty: round3(input.qty),
      totalTestingQty: nextTestingQty,
      reason: input.reason,
      createdAt: testing.createdAt.toISOString(),
    };
  });
}

export async function updateCaSettlement(
  ctx: AuthContext,
  caId: string,
  input: UpdateCaSettlementInput,
) {
  assertPermission(ctx, "sales:settlement_edit");

  const db = getDb();

  return db.$transaction(async (tx) => {
    const ca = await tx.employee.findFirst({
      where: { id: caId, stationId: ctx.stationId },
      select: { id: true, name: true, empCode: true },
    });
    if (!ca) {
      throw new NotFoundError("CA employee not found.");
    }

    const shift = await ensureShiftInstance(
      tx,
      ctx.stationId,
      input.businessDate,
      input.shiftNumber,
    );

    const existing = await tx.caShiftSettlement.findUnique({
      where: {
        shiftInstanceId_caId: {
          shiftInstanceId: shift.id,
          caId: ca.id,
        },
      },
    });

    const beforeState = existing
      ? {
          upiAmount: toNumber(existing.upiAmount),
          cardAmount: toNumber(existing.cardAmount),
          creditAmount: toNumber(existing.creditAmount),
        }
      : null;

    const nextUpi =
      input.upiAmount !== undefined
        ? input.upiAmount
        : existing
          ? toNumber(existing.upiAmount)
          : 0;
    const nextCard =
      input.cardAmount !== undefined
        ? input.cardAmount
        : existing
          ? toNumber(existing.cardAmount)
          : 0;

    const settlement = existing
      ? await tx.caShiftSettlement.update({
          where: { id: existing.id },
          data: {
            upiAmount: new Prisma.Decimal(nextUpi),
            cardAmount: new Prisma.Decimal(nextCard),
            version: { increment: 1 },
          },
        })
      : await tx.caShiftSettlement.create({
          data: {
            shiftInstanceId: shift.id,
            caId: ca.id,
            upiAmount: new Prisma.Decimal(nextUpi),
            cardAmount: new Prisma.Decimal(nextCard),
            creditAmount: new Prisma.Decimal(0),
          },
        });

    // Recompute CA total sales & deposits for this shift
    const [readings, deposits] = await Promise.all([
      tx.nozzleShiftReading.findMany({
        where: {
          shiftInstanceId: shift.id,
          assignment: { caId: ca.id },
        },
      }),
      tx.caDeposit.findMany({
        where: {
          shiftInstanceId: shift.id,
          caId: ca.id,
          status: { not: "REJECTED" },
        },
      }),
    ]);

    let totalSale = 0;
    for (const r of readings) {
      const net = netSale(
        toNumber(r.openingMeter),
        r.closingMeter !== null ? toNumber(r.closingMeter) : null,
        toNumber(r.testingQty),
      );
      totalSale += saleValue(net, toNumber(r.rate));
    }
    const depositedAmount = round2(
      deposits.reduce((sum, d) => sum + toNumber(d.amount), 0),
    );
    const creditAmount = toNumber(settlement.creditAmount);
    const cashExpected = round2(Math.max(0, totalSale - nextUpi - nextCard - creditAmount));
    const balance = caBalance(round2(totalSale), {
      cashDeposited: depositedAmount,
      upi: nextUpi,
      card: nextCard,
      credit: creditAmount,
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "CaShiftSettlement",
        entityId: settlement.id,
        action: beforeState ? "CA_SETTLEMENT_UPDATED" : "CA_SETTLEMENT_CREATED",
        beforeState: beforeState ?? Prisma.JsonNull,
        afterState: {
          upiAmount: nextUpi,
          cardAmount: nextCard,
          creditAmount,
          cashExpected,
          balance,
        },
      },
    });

    return {
      settlementId: settlement.id,
      ca,
      shiftInstanceId: shift.id,
      totalSale: round2(totalSale),
      upiAmount: round2(nextUpi),
      cardAmount: round2(nextCard),
      creditAmount: round2(creditAmount),
      depositedAmount,
      cashExpected,
      balance,
      status: (balance <= 0.01 ? "SETTLED" : "DUE") as "DUE" | "SETTLED",
    };
  });
}

export async function closeDay(
  ctx: AuthContext,
  input: CloseDayInput,
) {
  assertPermission(ctx, "sales:close_day");

  const db = getDb();
  const businessDate = parseDateOnly(input.businessDate);

  return db.$transaction(async (tx) => {
    const now = new Date();

    const shiftsToClose = await tx.shiftInstance.findMany({
      where: {
        stationId: ctx.stationId,
        businessDate,
        ...(input.shiftNumber !== undefined ? { shiftNumber: input.shiftNumber } : {}),
        status: { not: "CLOSED" },
      },
    });

    for (const s of shiftsToClose) {
      await tx.shiftInstance.update({
        where: { id: s.id },
        data: {
          status: "CLOSED",
          closedAt: now,
          closedById: ctx.userId,
          version: { increment: 1 },
        },
      });
    }

    const existingSheet = await tx.dailySheet.findUnique({
      where: {
        stationId_businessDate: {
          stationId: ctx.stationId,
          businessDate,
        },
      },
    });

    const dailySheet = existingSheet
      ? await tx.dailySheet.update({
          where: { id: existingSheet.id },
          data: {
            locked: true,
            lockedAt: now,
            version: { increment: 1 },
          },
        })
      : await tx.dailySheet.create({
          data: {
            stationId: ctx.stationId,
            businessDate,
            locked: true,
            lockedAt: now,
          },
        });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "DailySheet",
        entityId: dailySheet.id,
        action: "DAY_CLOSED",
        reason: input.note ?? null,
        beforeState: {
          locked: existingSheet?.locked ?? false,
          openShiftIds: shiftsToClose.map((s) => s.id),
        },
        afterState: {
          locked: true,
          lockedAt: now.toISOString(),
          closedShiftIds: shiftsToClose.map((s) => s.id),
          businessDate: formatDateOnly(businessDate),
        },
      },
    });

    return {
      dailySheetId: dailySheet.id,
      businessDate: input.businessDate,
      closedShiftCount: shiftsToClose.length,
      closedShiftIds: shiftsToClose.map((s) => s.id),
      locked: true,
      lockedAt: now.toISOString(),
    };
  });
}

