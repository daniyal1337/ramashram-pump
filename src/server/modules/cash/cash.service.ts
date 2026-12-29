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
import type {
  CashDenominationBreakdown,
  CashOverviewQueryInput,
  CreateCaDepositInput,
  CreateDrawerEntryInput,
  ReconcileDrawerInput,
  RejectDepositInput,
  ReverseDrawerEntryInput,
} from "./cash.schema";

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

const DENOM_SPECS: ReadonlyArray<{
  key: keyof CashDenominationBreakdown;
  label: string;
  value: number;
}> = [
  { key: "500", label: "500", value: 500 },
  { key: "200", label: "200", value: 200 },
  { key: "100", label: "100", value: 100 },
  { key: "50", label: "50", value: 50 },
  { key: "20", label: "20", value: 20 },
  { key: "10", label: "10", value: 10 },
  { key: "5c", label: "5", value: 5 },
  { key: "2c", label: "2", value: 2 },
  { key: "1c", label: "1", value: 1 },
];

export function calculateDenominations(denom: CashDenominationBreakdown): {
  totalPieces: number;
  calculatedCash: number;
} {
  let totalPieces = 0;
  let calculatedCash = 0;
  for (const spec of DENOM_SPECS) {
    const count = denom[spec.key] ?? 0;
    totalPieces += count;
    calculatedCash += count * spec.value;
  }
  return {
    totalPieces,
    calculatedCash: round2(calculatedCash),
  };
}

export function resolveAmountAndDenominations(
  denominations: CashDenominationBreakdown | undefined,
  explicitAmount: number | undefined,
  fieldLabel = "amount",
): {
  amount: number;
  totalPieces: number;
  denominations: CashDenominationBreakdown | null;
} {
  if (denominations) {
    const { totalPieces, calculatedCash } = calculateDenominations(denominations);
    if (explicitAmount !== undefined) {
      const roundedExplicit = round2(explicitAmount);
      if (Math.abs(calculatedCash - roundedExplicit) > 0.009) {
        throw new ValidationError(
          `Denomination total (₹${calculatedCash}) does not match ${fieldLabel} (₹${roundedExplicit}).`,
          { calculatedCash, [fieldLabel]: roundedExplicit },
        );
      }
    }
    if (calculatedCash <= 0 && fieldLabel === "amount") {
      throw new ValidationError("Total denomination amount must be greater than zero.");
    }
    return {
      amount: calculatedCash,
      totalPieces,
      denominations,
    };
  }

  if (explicitAmount === undefined) {
    throw new ValidationError(`Either denominations or ${fieldLabel} must be provided.`);
  }
  return {
    amount: round2(explicitAmount),
    totalPieces: 0,
    denominations: null,
  };
}

function parseStoredDenominations(raw: Prisma.JsonValue | null): CashDenominationBreakdown | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const get = (k: string): number => {
    const v = obj[k];
    return typeof v === "number" && Number.isFinite(v) ? v : 0;
  };
  return {
    "500": get("500"),
    "200": get("200"),
    "100": get("100"),
    "50": get("50"),
    "20": get("20"),
    "10": get("10"),
    "5c": get("5c"),
    "2c": get("2c"),
    "1c": get("1c"),
  };
}

/**
 * Signed cash drawer impact for a single entry.
 * Positive increases drawer cash; negative decreases drawer cash.
 */
export function drawerEntrySignedAmount(entryType: string, amount: number): number {
  switch (entryType) {
    case "OPENING":
    case "CA_CASH":
    case "CASH_ADDED":
    case "CREDIT_CASH_PAYMENT":
    case "TRANSFER_IN":
      return amount;
    case "WITHDRAWN":
    case "BANK_DEPOSIT":
    case "CASH_EXPENSE":
    case "TRANSFER_OUT":
      return -amount;
    case "REVERSAL":
      // REVERSAL stores the already-negated signed amount (or negative of original signed impact)
      return amount;
    default:
      return 0;
  }
}

export interface DrawerNoteInventoryRow {
  denomination: string;
  key: keyof CashDenominationBreakdown;
  faceValue: number;
  count: number;
  amount: number;
}

export function computeDrawerBreakdownAndInventory(
  entries: ReadonlyArray<{
    id: string;
    entryType: string;
    amount: Prisma.Decimal | number;
    denominations: Prisma.JsonValue | null;
    reversesEntryId: string | null;
  }>,
): {
  breakdown: {
    openingCash: number;
    caCashReceived: number;
    cashAdded: number;
    cashWithdrawn: number;
    bankDeposits: number;
    cashExpenses: number;
    transfersOut: number;
    transfersIn: number;
    expectedCash: number;
  };
  noteInventory: {
    rows: DrawerNoteInventoryRow[];
    totalPieces: number;
    totalAmount: number;
  };
} {
  const byId = new Map(entries.map((e) => [e.id, e]));
  const reversedIds = new Set(
    entries.map((e) => e.reversesEntryId).filter((id): id is string => id !== null),
  );

  let openingCash = 0;
  let caCashReceived = 0;
  let cashAdded = 0;
  let cashWithdrawn = 0;
  let bankDeposits = 0;
  let cashExpenses = 0;
  let transfersOut = 0;
  let transfersIn = 0;
  let expectedCash = 0;

  const counts: Record<keyof CashDenominationBreakdown, number> = {
    "500": 0,
    "200": 0,
    "100": 0,
    "50": 0,
    "20": 0,
    "10": 0,
    "5c": 0,
    "2c": 0,
    "1c": 0,
  };

  for (const entry of entries) {
    const amt = toNumber(entry.amount);
    const isReversed = reversedIds.has(entry.id);

    // Sum signed expectedCash across ALL entries (including reversals, which negate originals)
    if (entry.entryType === "REVERSAL") {
      expectedCash += amt;
    } else {
      expectedCash += drawerEntrySignedAmount(entry.entryType, amt);
    }

    // Breakdown totals skip entries that have been reversed so net totals match expectedCash
    if (entry.entryType === "REVERSAL" || isReversed) {
      if (entry.entryType === "REVERSAL" && entry.reversesEntryId) {
        const original = byId.get(entry.reversesEntryId);
        if (!original) {
          // Cross-day reversal: reflect sign directly without double-counting
          continue;
        }
      }
      continue;
    }

    switch (entry.entryType) {
      case "OPENING":
        openingCash += amt;
        break;
      case "CA_CASH":
      case "CREDIT_CASH_PAYMENT":
        caCashReceived += amt;
        break;
      case "CASH_ADDED":
        cashAdded += amt;
        break;
      case "WITHDRAWN":
        cashWithdrawn += amt;
        break;
      case "BANK_DEPOSIT":
        bankDeposits += amt;
        break;
      case "CASH_EXPENSE":
        cashExpenses += amt;
        break;
      case "TRANSFER_OUT":
        transfersOut += amt;
        break;
      case "TRANSFER_IN":
        transfersIn += amt;
        break;
    }

    const parsed = parseStoredDenominations(entry.denominations);
    if (parsed) {
      const sign = drawerEntrySignedAmount(entry.entryType, 1) >= 0 ? 1 : -1;
      for (const spec of DENOM_SPECS) {
        counts[spec.key] += sign * (parsed[spec.key] ?? 0);
      }
    }
  }

  let totalPieces = 0;
  let totalAmount = 0;
  const rows: DrawerNoteInventoryRow[] = DENOM_SPECS.map((spec) => {
    const count = counts[spec.key];
    const amount = round2(count * spec.value);
    totalPieces += count;
    totalAmount += amount;
    return {
      denomination: spec.label,
      key: spec.key,
      faceValue: spec.value,
      count,
      amount,
    };
  });

  return {
    breakdown: {
      openingCash: round2(openingCash),
      caCashReceived: round2(caCashReceived),
      cashAdded: round2(cashAdded),
      cashWithdrawn: round2(cashWithdrawn),
      bankDeposits: round2(bankDeposits),
      cashExpenses: round2(cashExpenses),
      transfersOut: round2(transfersOut),
      transfersIn: round2(transfersIn),
      expectedCash: round2(expectedCash),
    },
    noteInventory: {
      rows,
      totalPieces,
      totalAmount: round2(totalAmount),
    },
  };
}

export async function getCashOverview(
  ctx: AuthContext,
  input: CashOverviewQueryInput,
) {
  const canReadDrawer = hasPermission(ctx.role, "cash:drawer_read");
  const canReadSettlement = hasPermission(ctx.role, "cash:settlement_read");
  if (!canReadDrawer && !canReadSettlement) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission 'cash:drawer_read' or 'cash:settlement_read'.`,
    );
  }

  const db = getDb();
  const businessDate = parseDateOnly(input.businessDate);
  const isCaSelf = ctx.role === "CA";
  if (isCaSelf && !ctx.employeeId) {
    throw new ForbiddenError("CA user is not linked to an employee record.");
  }

  const [drawerEntries, shiftInstances] = await Promise.all([
    canReadDrawer
      ? db.cashDrawerEntry.findMany({
          where: {
            stationId: ctx.stationId,
            businessDate,
          },
          include: {
            createdBy: {
              select: { id: true, fullName: true, role: true },
            },
          },
          orderBy: { occurredAt: "desc" },
        })
      : Promise.resolve([]),
    db.shiftInstance.findMany({
      where: {
        stationId: ctx.stationId,
        businessDate,
      },
      select: { id: true, shiftNumber: true, shiftCode: true },
    }),
  ]);

  const shiftIds = shiftInstances.map((s) => s.id);
  const shiftMap = new Map(shiftInstances.map((s) => [s.id, s]));

  const depositWhere: Prisma.CaDepositWhereInput = {
    shiftInstanceId: { in: shiftIds },
    ...(isCaSelf && ctx.employeeId ? { caId: ctx.employeeId } : {}),
  };

  const settlementWhere: Prisma.CaShiftSettlementWhereInput = {
    shiftInstanceId: { in: shiftIds },
    ...(isCaSelf && ctx.employeeId ? { caId: ctx.employeeId } : {}),
  };

  const readingWhere: Prisma.NozzleShiftReadingWhereInput = {
    shiftInstanceId: { in: shiftIds },
    assignmentId: { not: null },
    ...(isCaSelf && ctx.employeeId
      ? { assignment: { caId: ctx.employeeId } }
      : {}),
  };

  const [deposits, settlements, readings] =
    shiftIds.length > 0
      ? await Promise.all([
          db.caDeposit.findMany({
            where: depositWhere,
            include: {
              ca: { select: { id: true, empCode: true, name: true } },
              cashier: { select: { id: true, empCode: true, name: true } },
            },
            orderBy: { occurredAt: "desc" },
          }),
          db.caShiftSettlement.findMany({
            where: settlementWhere,
            include: {
              ca: { select: { id: true, empCode: true, name: true } },
            },
          }),
          db.nozzleShiftReading.findMany({
            where: readingWhere,
            include: {
              assignment: {
                select: {
                  caId: true,
                  ca: { select: { id: true, empCode: true, name: true } },
                },
              },
            },
          }),
        ])
      : [[], [], []];

  const { breakdown, noteInventory } = computeDrawerBreakdownAndInventory(drawerEntries);

  const pendingDepositsRaw = deposits.filter((d) => d.status === "PENDING");
  const confirmedDepositsRaw = deposits.filter((d) => d.status === "CONFIRMED");
  const pendingApprovalsAmount = round2(
    pendingDepositsRaw.reduce((sum, d) => sum + toNumber(d.amount), 0),
  );

  // Build per-CA settlement accounts
  type CaAcc = {
    ca: { id: string; empCode: string; name: string };
    totalSales: number;
    upi: number;
    card: number;
    credit: number;
    deposited: number;
  };
  const caMap = new Map<string, CaAcc>();

  const ensureCa = (ca: { id: string; empCode: string; name: string }): CaAcc => {
    let acc = caMap.get(ca.id);
    if (!acc) {
      acc = { ca, totalSales: 0, upi: 0, card: 0, credit: 0, deposited: 0 };
      caMap.set(ca.id, acc);
    }
    return acc;
  };

  for (const r of readings) {
    if (!r.assignment?.ca || r.closingMeter == null) continue;
    const gross = toNumber(r.closingMeter) - toNumber(r.openingMeter);
    const netQty = Math.max(0, gross - toNumber(r.testingQty));
    const amount = netQty * toNumber(r.rate);
    ensureCa(r.assignment.ca).totalSales += amount;
  }

  for (const s of settlements) {
    const acc = ensureCa(s.ca);
    acc.upi += toNumber(s.upiAmount);
    acc.card += toNumber(s.cardAmount);
    acc.credit += toNumber(s.creditAmount);
  }

  for (const d of confirmedDepositsRaw) {
    ensureCa(d.ca).deposited += toNumber(d.amount);
  }

  const caAccounts = Array.from(caMap.values()).map((acc) => {
    const totalSales = round2(acc.totalSales);
    const upi = round2(acc.upi);
    const card = round2(acc.card);
    const credit = round2(acc.credit);
    const deposited = round2(acc.deposited);
    const balance = round2(totalSales - (upi + card + credit + deposited));
    const status: "PENDING" | "EXCESS" | "SETTLED" =
      balance > 0.009 ? "PENDING" : balance < -0.009 ? "EXCESS" : "SETTLED";
    return { ca: acc.ca, totalSales, upi, card, credit, deposited, balance, status };
  });

  const formatDeposit = (d: (typeof deposits)[number]) => ({
    id: d.id,
    occurredAt: d.occurredAt.toISOString(),
    ca: d.ca,
    shiftNumber: shiftMap.get(d.shiftInstanceId)?.shiftNumber ?? null,
    depositType: d.depositType,
    denominations: parseStoredDenominations(d.denominations),
    cashier: d.cashier,
    amount: round2(toNumber(d.amount)),
    status: d.status,
    remarks: d.remarks,
    rejectReason: d.rejectReason,
    receiptUrl: d.receiptUrl,
  });

  return {
    businessDate: input.businessDate,
    kpis: {
      expectedDrawerCash: breakdown.expectedCash,
      openingCash: breakdown.openingCash,
      caCashReceived: breakdown.caCashReceived,
      confirmedDepositsCount: confirmedDepositsRaw.length,
      bankDepositsToday: breakdown.bankDeposits,
      cashExpensesToday: breakdown.cashExpenses,
      pendingApprovalsCount: pendingDepositsRaw.length,
      pendingApprovalsAmount,
    },
    drawerBreakdown: breakdown,
    drawerNoteInventory: noteInventory,
    drawerHistory: drawerEntries.map((e) => ({
      id: e.id,
      occurredAt: e.occurredAt.toISOString(),
      entryType: e.entryType,
      note: e.note,
      denominations: parseStoredDenominations(e.denominations),
      createdBy: e.createdBy,
      amount: round2(toNumber(e.amount)),
      reversesEntryId: e.reversesEntryId,
    })),
    pendingDeposits: pendingDepositsRaw.map((d) => {
      const f = formatDeposit(d);
      return {
        id: f.id,
        ca: f.ca,
        shiftNumber: f.shiftNumber,
        depositType: f.depositType,
        occurredAt: f.occurredAt,
        remarks: f.remarks,
        denominations: f.denominations,
        amount: f.amount,
      };
    }),
    caAccounts,
    allDepositsToday: deposits.map(formatDeposit),
  };
}

export async function recordDrawerEntry(
  ctx: AuthContext,
  input: CreateDrawerEntryInput,
) {
  assertPermission(ctx, "cash:drawer_mutate");

  const resolved = resolveAmountAndDenominations(
    input.denominations,
    input.amount,
    "amount",
  );

  const db = getDb();
  const businessDate = parseDateOnly(input.businessDate);

  return db.$transaction(async (tx) => {
    let shiftInstanceId: string | null = null;
    if (input.shiftNumber !== undefined) {
      const shift = await tx.shiftInstance.findUnique({
        where: {
          stationId_businessDate_shiftNumber: {
            stationId: ctx.stationId,
            businessDate,
            shiftNumber: input.shiftNumber,
          },
        },
        select: { id: true },
      });
      if (!shift) {
        throw new NotFoundError(
          `Shift ${input.shiftNumber} not found for ${input.businessDate}.`,
        );
      }
      shiftInstanceId = shift.id;
    }

    const entry = await tx.cashDrawerEntry.create({
      data: {
        stationId: ctx.stationId,
        businessDate,
        shiftInstanceId,
        entryType: input.entryType,
        amount: new Prisma.Decimal(resolved.amount.toFixed(2)),
        denominations: resolved.denominations
          ? (resolved.denominations as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        note: input.note ?? null,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "CASH_DRAWER_ENTRY_CREATED",
        entityType: "CashDrawerEntry",
        entityId: entry.id,
        afterState: {
          businessDate: input.businessDate,
          entryType: entry.entryType,
          amount: resolved.amount,
          totalPieces: resolved.totalPieces,
          note: entry.note,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: entry.id,
      businessDate: input.businessDate,
      entryType: entry.entryType,
      amount: resolved.amount,
      totalPieces: resolved.totalPieces,
      denominations: resolved.denominations,
      note: entry.note,
      occurredAt: entry.occurredAt.toISOString(),
    };
  });
}

export async function reverseDrawerEntry(
  ctx: AuthContext,
  entryId: string,
  input: ReverseDrawerEntryInput,
) {
  assertPermission(ctx, "cash:drawer_reverse");

  const db = getDb();

  return db.$transaction(async (tx) => {
    const original = await tx.cashDrawerEntry.findFirst({
      where: { id: entryId, stationId: ctx.stationId },
      include: { reversedBy: { select: { id: true } } },
    });

    if (!original) {
      throw new NotFoundError("Cash drawer entry not found.");
    }
    if (original.entryType === "REVERSAL") {
      throw new ConflictError("Cannot reverse a REVERSAL entry.");
    }
    if (original.reversedBy) {
      throw new ConflictError("This cash drawer entry has already been reversed.");
    }

    const originalSigned = drawerEntrySignedAmount(
      original.entryType,
      toNumber(original.amount),
    );
    const reversalAmount = round2(-originalSigned);

    const reversal = await tx.cashDrawerEntry.create({
      data: {
        stationId: ctx.stationId,
        businessDate: original.businessDate,
        shiftInstanceId: original.shiftInstanceId,
        entryType: "REVERSAL",
        amount: new Prisma.Decimal(reversalAmount.toFixed(2)),
        denominations: original.denominations
          ? (original.denominations as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        reversesEntryId: original.id,
        sourceRefType: "CashDrawerEntry",
        sourceRefId: original.id,
        note: `REVERSAL: ${input.reason}`,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "CASH_DRAWER_ENTRY_REVERSED",
        entityType: "CashDrawerEntry",
        entityId: reversal.id,
        beforeState: {
          originalEntryId: original.id,
          entryType: original.entryType,
          amount: toNumber(original.amount),
        } as Prisma.InputJsonValue,
        afterState: {
          reversalEntryId: reversal.id,
          reversesEntryId: original.id,
          amount: reversalAmount,
          reason: input.reason,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: reversal.id,
      reversesEntryId: original.id,
      businessDate: formatDateOnly(original.businessDate),
      entryType: reversal.entryType,
      amount: reversalAmount,
      note: reversal.note,
      occurredAt: reversal.occurredAt.toISOString(),
    };
  });
}

export async function reconcileDrawer(
  ctx: AuthContext,
  input: ReconcileDrawerInput,
) {
  assertPermission(ctx, "cash:drawer_mutate");

  const resolved = resolveAmountAndDenominations(
    input.denominations,
    input.physicalCash,
    "physicalCash",
  );

  const db = getDb();
  const businessDate = parseDateOnly(input.businessDate);

  const entries = await db.cashDrawerEntry.findMany({
    where: {
      stationId: ctx.stationId,
      businessDate,
    },
    select: {
      id: true,
      entryType: true,
      amount: true,
      denominations: true,
      reversesEntryId: true,
    },
  });

  const { breakdown } = computeDrawerBreakdownAndInventory(entries);
  const expectedCash = breakdown.expectedCash;
  const physicalCash = resolved.amount;
  const variance = round2(physicalCash - expectedCash);
  const status: "SHORTAGE" | "EXCESS" | "MATCHED" =
    variance < -0.009 ? "SHORTAGE" : variance > 0.009 ? "EXCESS" : "MATCHED";

  await db.auditLog.create({
    data: {
      stationId: ctx.stationId,
      actorId: ctx.userId,
      action: "CASH_DRAWER_RECONCILED",
      entityType: "CashDrawer",
      entityId: `${ctx.stationId}:${input.businessDate}`,
      afterState: {
        businessDate: input.businessDate,
        expectedCash,
        physicalCash,
        variance,
        status,
        totalPieces: resolved.totalPieces,
        note: input.note ?? null,
      } as Prisma.InputJsonValue,
    },
  });

  return {
    businessDate: input.businessDate,
    expectedCash,
    physicalCash,
    variance,
    status,
    totalPieces: resolved.totalPieces,
    denominations: resolved.denominations,
    note: input.note ?? null,
  };
}

export async function recordCaDeposit(
  ctx: AuthContext,
  input: CreateCaDepositInput,
) {
  const canSubmit = hasPermission(ctx.role, "cash:deposit_submit");
  const canMutateDrawer = hasPermission(ctx.role, "cash:drawer_mutate");
  if (!canSubmit && !canMutateDrawer) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission 'cash:deposit_submit' or 'cash:drawer_mutate'.`,
    );
  }

  const isCa = ctx.role === "CA";
  if (isCa && (!ctx.employeeId || ctx.employeeId !== input.caId)) {
    throw new ForbiddenError("CA can only submit deposits for their own account.");
  }

  const resolved = resolveAmountAndDenominations(
    input.denominations,
    input.amount,
    "amount",
  );

  const db = getDb();
  const businessDate = parseDateOnly(input.businessDate);
  const canConfirmNow =
    !isCa &&
    hasPermission(ctx.role, "cash:deposit_confirm") &&
    (input.confirmImmediately ?? true);

  return db.$transaction(async (tx) => {
    const ca = await tx.employee.findFirst({
      where: { id: input.caId, stationId: ctx.stationId },
      select: { id: true, empCode: true, name: true },
    });
    if (!ca) {
      throw new NotFoundError("CA employee not found in this station.");
    }

    const shift = await tx.shiftInstance.findUnique({
      where: {
        stationId_businessDate_shiftNumber: {
          stationId: ctx.stationId,
          businessDate,
          shiftNumber: input.shiftNumber,
        },
      },
      select: { id: true, shiftNumber: true },
    });
    if (!shift) {
      throw new NotFoundError(
        `Shift ${input.shiftNumber} not found for ${input.businessDate}.`,
      );
    }

    const settlement = await tx.caShiftSettlement.findUnique({
      where: {
        shiftInstanceId_caId: {
          shiftInstanceId: shift.id,
          caId: ca.id,
        },
      },
      select: { id: true },
    });

    const deposit = await tx.caDeposit.create({
      data: {
        shiftInstanceId: shift.id,
        settlementId: settlement?.id ?? null,
        caId: ca.id,
        cashierId: canConfirmNow ? ctx.employeeId : null,
        depositType: input.depositType,
        amount: new Prisma.Decimal(resolved.amount.toFixed(2)),
        denominations: resolved.denominations
          ? (resolved.denominations as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        status: canConfirmNow ? "CONFIRMED" : "PENDING",
        receiptUrl: input.receiptUrl ?? null,
        remarks: input.remarks ?? null,
        confirmedAt: canConfirmNow ? new Date() : null,
      },
    });

    if (canConfirmNow) {
      await tx.cashDrawerEntry.create({
        data: {
          stationId: ctx.stationId,
          businessDate,
          shiftInstanceId: shift.id,
          entryType: "CA_CASH",
          amount: new Prisma.Decimal(resolved.amount.toFixed(2)),
          denominations: resolved.denominations
            ? (resolved.denominations as unknown as Prisma.InputJsonValue)
            : Prisma.JsonNull,
          sourceRefType: "CaDeposit",
          sourceRefId: deposit.id,
          note: input.remarks ?? `CA Deposit from ${ca.name} (${ca.empCode})`,
          createdById: ctx.userId,
        },
      });
    }

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: canConfirmNow ? "CA_DEPOSIT_CONFIRMED" : "CA_DEPOSIT_SUBMITTED",
        entityType: "CaDeposit",
        entityId: deposit.id,
        afterState: {
          caId: ca.id,
          shiftNumber: input.shiftNumber,
          businessDate: input.businessDate,
          depositType: deposit.depositType,
          amount: resolved.amount,
          status: deposit.status,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: deposit.id,
      ca,
      shiftNumber: input.shiftNumber,
      businessDate: input.businessDate,
      depositType: deposit.depositType,
      amount: resolved.amount,
      totalPieces: resolved.totalPieces,
      denominations: resolved.denominations,
      status: deposit.status,
      remarks: deposit.remarks,
      receiptUrl: deposit.receiptUrl,
      occurredAt: deposit.occurredAt.toISOString(),
    };
  });
}

export async function confirmCaDeposit(ctx: AuthContext, depositId: string) {
  assertPermission(ctx, "cash:deposit_confirm");

  const db = getDb();

  return db.$transaction(async (tx) => {
    const deposit = await tx.caDeposit.findFirst({
      where: {
        id: depositId,
        shiftInstance: { stationId: ctx.stationId },
      },
      include: {
        shiftInstance: { select: { id: true, businessDate: true, shiftNumber: true } },
        ca: { select: { id: true, empCode: true, name: true } },
      },
    });

    if (!deposit) {
      throw new NotFoundError("CA deposit not found.");
    }
    if (deposit.status !== "PENDING") {
      throw new ConflictError(`Deposit is already ${deposit.status}.`);
    }

    const updated = await tx.caDeposit.update({
      where: { id: deposit.id },
      data: {
        status: "CONFIRMED",
        cashierId: ctx.employeeId,
        confirmedAt: new Date(),
      },
    });

    const drawerEntry = await tx.cashDrawerEntry.create({
      data: {
        stationId: ctx.stationId,
        businessDate: deposit.shiftInstance.businessDate,
        shiftInstanceId: deposit.shiftInstanceId,
        entryType: "CA_CASH",
        amount: deposit.amount,
        denominations: deposit.denominations
          ? (deposit.denominations as unknown as Prisma.InputJsonValue)
          : Prisma.JsonNull,
        sourceRefType: "CaDeposit",
        sourceRefId: deposit.id,
        note:
          deposit.remarks ??
          `CA Deposit confirmed from ${deposit.ca.name} (${deposit.ca.empCode})`,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "CA_DEPOSIT_CONFIRMED",
        entityType: "CaDeposit",
        entityId: deposit.id,
        beforeState: { status: "PENDING" } as Prisma.InputJsonValue,
        afterState: {
          status: "CONFIRMED",
          cashierId: ctx.employeeId,
          drawerEntryId: drawerEntry.id,
          amount: toNumber(deposit.amount),
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      drawerEntryId: drawerEntry.id,
      amount: round2(toNumber(updated.amount)),
      confirmedAt: updated.confirmedAt?.toISOString() ?? null,
    };
  });
}

export async function rejectCaDeposit(
  ctx: AuthContext,
  depositId: string,
  input: RejectDepositInput,
) {
  assertPermission(ctx, "cash:deposit_confirm");

  const db = getDb();

  return db.$transaction(async (tx) => {
    const deposit = await tx.caDeposit.findFirst({
      where: {
        id: depositId,
        shiftInstance: { stationId: ctx.stationId },
      },
    });

    if (!deposit) {
      throw new NotFoundError("CA deposit not found.");
    }
    if (deposit.status !== "PENDING") {
      throw new ConflictError(`Deposit is already ${deposit.status}.`);
    }

    const updated = await tx.caDeposit.update({
      where: { id: deposit.id },
      data: {
        status: "REJECTED",
        cashierId: ctx.employeeId,
        rejectReason: input.reason,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "CA_DEPOSIT_REJECTED",
        entityType: "CaDeposit",
        entityId: deposit.id,
        beforeState: { status: "PENDING" } as Prisma.InputJsonValue,
        afterState: {
          status: "REJECTED",
          rejectReason: input.reason,
        } as Prisma.InputJsonValue,
      },
    });

    return {
      id: updated.id,
      status: updated.status,
      rejectReason: updated.rejectReason,
    };
  });
}

