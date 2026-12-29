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
  CreateCreditCustomerInput,
  CreateCreditPaymentInput,
  CreateCreditSaleInput,
  CreditOverviewQueryInput,
  ReverseCreditTxInput,
  StatementQueryInput,
} from "./credit.schema";

export type CustomerCreditStatus = "PENDING" | "PAID" | "OVERDUE" | "LIMIT_EXCEEDED";

const OVERDUE_DAYS_THRESHOLD = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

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

/**
 * Signed balance delta of a single CreditTransaction:
 * - SALE increases customer outstanding (+amount)
 * - PAYMENT decreases customer outstanding (-amount)
 * - REVERSAL negates the original transaction's effect
 */
export function signedTxDelta(tx: {
  txType: "SALE" | "PAYMENT" | "REVERSAL";
  amount: Prisma.Decimal | number;
  reversesTx?: { txType: "SALE" | "PAYMENT" | "REVERSAL" } | null;
}): number {
  const amt = toNumber(tx.amount);
  if (tx.txType === "SALE") return amt;
  if (tx.txType === "PAYMENT") return -amt;
  // REVERSAL
  if (amt < 0) return amt;
  const origType = tx.reversesTx?.txType;
  if (origType === "PAYMENT") return amt;
  // Default: reversing a SALE reduces outstanding
  return -amt;
}

export function deriveCustomerStatus(params: {
  outstanding: number;
  creditLimit: number;
  referenceDate: Date;
  lastActivityAt: Date | null;
  sinceDate: Date | null;
}): CustomerCreditStatus {
  const { outstanding, creditLimit, referenceDate, lastActivityAt, sinceDate } = params;
  if (outstanding <= 0) return "PAID";
  if (creditLimit > 0 && outstanding > creditLimit) return "LIMIT_EXCEEDED";
  const anchor = lastActivityAt ?? sinceDate;
  if (anchor) {
    const days = Math.floor((referenceDate.getTime() - anchor.getTime()) / MS_PER_DAY);
    if (days > OVERDUE_DAYS_THRESHOLD) return "OVERDUE";
  }
  return "PENDING";
}

function assertCanCreateCustomer(ctx: AuthContext): void {
  if (!hasPermission(ctx.role, "credit:sale") && !hasPermission(ctx.role, "credit:payment")) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission 'credit:sale' or 'credit:payment'.`,
    );
  }
}

export function resolveStatementPeriod(query: StatementQueryInput): {
  from: Date;
  to: Date;
} {
  const today = parseDateOnly(todayDateOnly());
  if (query.period === "custom") {
    const from = parseDateOnly(query.from!);
    const to = parseDateOnly(query.to!);
    if (to < from) {
      throw new ValidationError("'to' date must be on or after 'from' date.");
    }
    return { from, to };
  }
  if (query.period === "7d") {
    return {
      from: new Date(today.getTime() - 6 * MS_PER_DAY),
      to: today,
    };
  }
  if (query.period === "month") {
    const from = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
    return { from, to: today };
  }
  // default: 30d
  return {
    from: new Date(today.getTime() - 29 * MS_PER_DAY),
    to: today,
  };
}

// ---------------------------------------------------------------------------
// 1. Credit Overview
// ---------------------------------------------------------------------------

export async function getCreditOverview(
  ctx: AuthContext,
  query: CreditOverviewQueryInput,
) {
  assertPermission(ctx, "credit:read");
  const db = getDb();
  const businessDateStr = query.businessDate ?? todayDateOnly();
  const businessDate = parseDateOnly(businessDateStr);

  const customers = await db.creditCustomer.findMany({
    where: { stationId: ctx.stationId },
    include: {
      vehicles: { orderBy: { regNo: "asc" } },
      transactions: {
        orderBy: [{ businessDate: "asc" }, { createdAt: "asc" }],
        include: {
          reversesTx: { select: { txType: true } },
          shiftInstance: { select: { shiftNumber: true } },
          ca: { select: { name: true } },
        },
      },
    },
    orderBy: { businessName: "asc" },
  });

  let totalOutstanding = 0;
  let totalVehicles = 0;
  let needsFollowUpCount = 0;
  let needsFollowUpAmount = 0;
  let totalTransactions = 0;
  let salesCount = 0;
  let paymentsCount = 0;

  // Daily register aggregation
  let dailyUdharGiven = 0;
  let dailySalesCount = 0;
  let dailyFuelLitres = 0;
  let dailyPaymentsReceived = 0;
  let dailyPaymentsCount = 0;
  const dailyPartyIds = new Set<string>();
  const dailyEntries: Array<{
    id: string;
    customerId: string;
    customerName: string;
    type: "SALE" | "PAYMENT" | "REVERSAL";
    fuelType: string | null;
    qty: number | null;
    vehicleNo: string | null;
    shiftNumber: number | null;
    caName: string | null;
    amount: number;
    occurredAt: string;
  }> = [];

  const allCustomerRows = customers.map((c) => {
    const opening = toNumber(c.openingBalance);
    let balance = opening;
    let lastActivityAt: Date | null = null;

    for (const tx of c.transactions) {
      totalTransactions += 1;
      if (tx.txType === "SALE") salesCount += 1;
      if (tx.txType === "PAYMENT") paymentsCount += 1;

      const delta = signedTxDelta(tx);
      balance += delta;

      if (!lastActivityAt || tx.createdAt > lastActivityAt) {
        lastActivityAt = tx.createdAt;
      }

      if (formatDateOnly(tx.businessDate) === businessDateStr) {
        dailyPartyIds.add(c.id);
        const amt = round2(toNumber(tx.amount));
        if (tx.txType === "SALE") {
          dailyUdharGiven += amt;
          dailySalesCount += 1;
          dailyFuelLitres += toNumber(tx.litres);
        } else if (tx.txType === "PAYMENT") {
          dailyPaymentsReceived += amt;
          dailyPaymentsCount += 1;
        }
        dailyEntries.push({
          id: tx.id,
          customerId: c.id,
          customerName: c.businessName,
          type: tx.txType,
          fuelType: tx.fuelType,
          qty: tx.litres != null ? round3(toNumber(tx.litres)) : null,
          vehicleNo: tx.vehicleNo,
          shiftNumber: tx.shiftInstance?.shiftNumber ?? null,
          caName: tx.ca?.name ?? null,
          amount: amt,
          occurredAt: tx.createdAt.toISOString(),
        });
      }
    }

    const outstanding = round2(balance);
    const creditLimit = round2(toNumber(c.creditLimit));
    const limitUsedPercent =
      creditLimit > 0 ? round2((Math.max(0, outstanding) / creditLimit) * 100) : 0;
    const status = deriveCustomerStatus({
      outstanding,
      creditLimit,
      referenceDate: businessDate,
      lastActivityAt,
      sinceDate: c.sinceDate,
    });

    totalOutstanding += Math.max(0, outstanding);
    totalVehicles += c.vehicles.length;
    if (status === "OVERDUE" || status === "LIMIT_EXCEEDED") {
      needsFollowUpCount += 1;
      needsFollowUpAmount += Math.max(0, outstanding);
    }

    return {
      id: c.id,
      name: c.businessName,
      contact: c.contactPerson,
      phone: c.phone,
      vehicleCount: c.vehicles.length,
      vehicles: c.vehicles.map((v) => v.regNo),
      creditLimit,
      outstanding,
      limitUsedPercent,
      lastActivityAt: lastActivityAt ? lastActivityAt.toISOString() : null,
      status,
    };
  });

  const searchLower = query.search?.trim().toLowerCase() ?? "";
  const filteredCustomers = allCustomerRows.filter((c) => {
    if (query.status !== "ALL" && c.status !== query.status) return false;
    if (searchLower.length > 0) {
      const hay = [
        c.name,
        c.contact ?? "",
        c.phone ?? "",
        ...c.vehicles,
      ]
        .join(" ")
        .toLowerCase();
      if (!hay.includes(searchLower)) return false;
    }
    return true;
  });

  dailyEntries.sort((a, b) => (a.occurredAt < b.occurredAt ? 1 : -1));

  return {
    kpis: {
      totalOutstanding: round2(totalOutstanding),
      creditCustomersCount: customers.length,
      totalVehicles,
      needsFollowUpCount,
      needsFollowUpAmount: round2(needsFollowUpAmount),
      totalTransactions,
      salesCount,
      paymentsCount,
    },
    dailyRegister: {
      date: businessDateStr,
      udharGiven: round2(dailyUdharGiven),
      salesCount: dailySalesCount,
      fuelOnCreditLitres: round3(dailyFuelLitres),
      paymentsReceived: round2(dailyPaymentsReceived),
      paymentsCount: dailyPaymentsCount,
      netUdhar: round2(dailyUdharGiven - dailyPaymentsReceived),
      partiesCount: dailyPartyIds.size,
      entries: dailyEntries,
    },
    customers: filteredCustomers,
  };
}

// ---------------------------------------------------------------------------
// 2. Create Credit Customer
// ---------------------------------------------------------------------------

export async function createCreditCustomer(
  ctx: AuthContext,
  input: CreateCreditCustomerInput,
) {
  assertCanCreateCustomer(ctx);
  const db = getDb();

  const uniqueVehicles = Array.from(new Set(input.vehicleNumbers));

  const created = await db.$transaction(async (tx) => {
    const customer = await tx.creditCustomer.create({
      data: {
        stationId: ctx.stationId,
        businessName: input.name,
        contactPerson: input.contact ?? null,
        phone: input.phone ?? null,
        address: input.address ?? null,
        creditLimit: new Prisma.Decimal(round2(input.creditLimit)),
        openingBalance: new Prisma.Decimal(round2(input.openingBalance)),
        sinceDate: parseDateOnly(todayDateOnly()),
        ...(uniqueVehicles.length > 0
          ? {
              vehicles: {
                create: uniqueVehicles.map((regNo) => ({ regNo })),
              },
            }
          : {}),
      },
      include: { vehicles: true },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "CreditCustomer",
        entityId: customer.id,
        action: "CREATE",
        beforeState: Prisma.JsonNull,
        afterState: {
          businessName: customer.businessName,
          contactPerson: customer.contactPerson,
          phone: customer.phone,
          creditLimit: toNumber(customer.creditLimit),
          openingBalance: toNumber(customer.openingBalance),
          vehicles: customer.vehicles.map((v) => v.regNo),
        },
      },
    });

    return customer;
  });

  return {
    id: created.id,
    name: created.businessName,
    contact: created.contactPerson,
    phone: created.phone,
    address: created.address,
    creditLimit: round2(toNumber(created.creditLimit)),
    openingBalance: round2(toNumber(created.openingBalance)),
    vehicles: created.vehicles.map((v) => v.regNo),
    createdAt: created.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 3. Customer Detail & Chronological Ledger
// ---------------------------------------------------------------------------

export async function getCreditCustomerDetail(
  ctx: AuthContext,
  customerId: string,
) {
  assertPermission(ctx, "credit:read");
  const db = getDb();

  const customer = await db.creditCustomer.findFirst({
    where: { id: customerId, stationId: ctx.stationId },
    include: {
      vehicles: { orderBy: { regNo: "asc" } },
      transactions: {
        orderBy: [{ businessDate: "asc" }, { createdAt: "asc" }],
        include: {
          reversesTx: { select: { id: true, txType: true } },
          reversedBy: { select: { id: true } },
          shiftInstance: { select: { shiftNumber: true } },
          ca: { select: { id: true, name: true } },
          pump: { select: { id: true, unitLabel: true } },
          nozzle: { select: { id: true, displayCode: true } },
        },
      },
    },
  });

  if (!customer) {
    throw new NotFoundError("Credit customer not found.");
  }

  let runningBalance = toNumber(customer.openingBalance);
  let lastActivityAt: Date | null = null;

  const ledger = customer.transactions.map((tx) => {
    const delta = signedTxDelta(tx);
    runningBalance = round2(runningBalance + delta);
    if (!lastActivityAt || tx.createdAt > lastActivityAt) {
      lastActivityAt = tx.createdAt;
    }

    return {
      id: tx.id,
      type: tx.txType,
      businessDate: formatDateOnly(tx.businessDate),
      fuelType: tx.fuelType,
      qty: tx.litres != null ? round3(toNumber(tx.litres)) : null,
      rate: tx.rate != null ? round2(toNumber(tx.rate)) : null,
      amount: round2(toNumber(tx.amount)),
      debit: delta > 0 ? round2(delta) : 0,
      credit: delta < 0 ? round2(Math.abs(delta)) : 0,
      runningBalance,
      vehicleNo: tx.vehicleNo,
      pumpLabel: tx.pump?.unitLabel ?? null,
      nozzleCode: tx.nozzle?.displayCode ?? null,
      shiftNumber: tx.shiftInstance?.shiftNumber ?? null,
      caName: tx.ca?.name ?? null,
      paymentMethod: tx.paymentMethod,
      referenceNo: tx.referenceNo,
      note: tx.note,
      reversesTxId: tx.reversesTxId,
      isReversed: Boolean(tx.reversedBy),
      createdAt: tx.createdAt.toISOString(),
    };
  });

  const creditLimit = round2(toNumber(customer.creditLimit));
  const outstanding = round2(runningBalance);
  const status = deriveCustomerStatus({
    outstanding,
    creditLimit,
    referenceDate: parseDateOnly(todayDateOnly()),
    lastActivityAt,
    sinceDate: customer.sinceDate,
  });

  return {
    customer: {
      id: customer.id,
      name: customer.businessName,
      contact: customer.contactPerson,
      phone: customer.phone,
      address: customer.address,
      creditLimit,
      openingBalance: round2(toNumber(customer.openingBalance)),
      sinceDate: customer.sinceDate ? formatDateOnly(customer.sinceDate) : null,
      vehicles: customer.vehicles.map((v) => ({ id: v.id, regNo: v.regNo })),
    },
    outstanding,
    limitUsedPercent:
      creditLimit > 0 ? round2((Math.max(0, outstanding) / creditLimit) * 100) : 0,
    status,
    ledger,
  };
}

// ---------------------------------------------------------------------------
// 4. Record Credit Sale / Udhar (Append-Only)
// ---------------------------------------------------------------------------

export async function recordCreditSale(
  ctx: AuthContext,
  input: CreateCreditSaleInput,
) {
  assertPermission(ctx, "credit:sale");
  const db = getDb();

  const businessDate = parseDateOnly(input.businessDate);
  const amount = round2(input.qty * input.rate);

  const created = await db.$transaction(async (tx) => {
    const customer = await tx.creditCustomer.findFirst({
      where: { id: input.customerId, stationId: ctx.stationId },
      select: { id: true, businessName: true },
    });
    if (!customer) {
      throw new NotFoundError("Credit customer not found.");
    }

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
      shiftInstanceId = shift?.id ?? null;
    }

    const entry = await tx.creditTransaction.create({
      data: {
        customerId: customer.id,
        txType: "SALE",
        businessDate,
        fuelType: input.fuelType,
        litres: new Prisma.Decimal(round3(input.qty)),
        rate: new Prisma.Decimal(round2(input.rate)),
        amount: new Prisma.Decimal(amount),
        vehicleNo: input.vehicleNo ? input.vehicleNo.toUpperCase() : null,
        pumpId: input.pumpId ?? null,
        nozzleId: input.nozzleId ?? null,
        shiftInstanceId,
        caId: input.caId ?? (ctx.role === "CA" ? ctx.employeeId : null),
        note: input.note ?? null,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "CreditTransaction",
        entityId: entry.id,
        action: "CREATE_SALE",
        beforeState: Prisma.JsonNull,
        afterState: {
          customerId: customer.id,
          txType: "SALE",
          businessDate: input.businessDate,
          fuelType: input.fuelType,
          qty: round3(input.qty),
          rate: round2(input.rate),
          amount,
          vehicleNo: entry.vehicleNo,
        },
      },
    });

    return entry;
  });

  return {
    id: created.id,
    customerId: created.customerId,
    type: created.txType,
    businessDate: formatDateOnly(created.businessDate),
    fuelType: created.fuelType,
    qty: created.litres != null ? round3(toNumber(created.litres)) : null,
    rate: created.rate != null ? round2(toNumber(created.rate)) : null,
    amount: round2(toNumber(created.amount)),
    vehicleNo: created.vehicleNo,
    note: created.note,
    createdAt: created.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 5. Receive Credit Payment (Append-Only + Cash Drawer Entry for CASH)
// ---------------------------------------------------------------------------

export async function recordCreditPayment(
  ctx: AuthContext,
  input: CreateCreditPaymentInput,
) {
  assertPermission(ctx, "credit:payment");
  const db = getDb();

  const businessDate = parseDateOnly(input.businessDate);
  const amount = round2(input.amount);

  const created = await db.$transaction(async (tx) => {
    const customer = await tx.creditCustomer.findFirst({
      where: { id: input.customerId, stationId: ctx.stationId },
      select: { id: true, businessName: true },
    });
    if (!customer) {
      throw new NotFoundError("Credit customer not found.");
    }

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
      shiftInstanceId = shift?.id ?? null;
    }

    const entry = await tx.creditTransaction.create({
      data: {
        customerId: customer.id,
        txType: "PAYMENT",
        businessDate,
        amount: new Prisma.Decimal(amount),
        paymentMethod: input.method,
        referenceNo: input.referenceNo ?? null,
        shiftInstanceId,
        note: input.note ?? null,
        createdById: ctx.userId,
      },
    });

    let cashDrawerEntryId: string | null = null;
    if (input.method === "CASH") {
      const drawerEntry = await tx.cashDrawerEntry.create({
        data: {
          stationId: ctx.stationId,
          businessDate,
          shiftInstanceId,
          entryType: "CREDIT_CASH_PAYMENT",
          amount: new Prisma.Decimal(amount),
          sourceRefType: "CreditTransaction",
          sourceRefId: entry.id,
          note: `Credit payment from ${customer.businessName}${input.note ? `: ${input.note}` : ""}`,
          createdById: ctx.userId,
        },
      });
      cashDrawerEntryId = drawerEntry.id;
    }

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "CreditTransaction",
        entityId: entry.id,
        action: "CREATE_PAYMENT",
        beforeState: Prisma.JsonNull,
        afterState: {
          customerId: customer.id,
          txType: "PAYMENT",
          businessDate: input.businessDate,
          amount,
          method: input.method,
          referenceNo: input.referenceNo ?? null,
          cashDrawerEntryId,
        },
      },
    });

    return { entry, cashDrawerEntryId };
  });

  return {
    id: created.entry.id,
    customerId: created.entry.customerId,
    type: created.entry.txType,
    businessDate: formatDateOnly(created.entry.businessDate),
    amount: round2(toNumber(created.entry.amount)),
    method: created.entry.paymentMethod,
    referenceNo: created.entry.referenceNo,
    cashDrawerEntryId: created.cashDrawerEntryId,
    note: created.entry.note,
    createdAt: created.entry.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 6. Reverse Credit Transaction (Append-Only Compensating REVERSAL)
// ---------------------------------------------------------------------------

export async function reverseCreditTransaction(
  ctx: AuthContext,
  txId: string,
  input: ReverseCreditTxInput,
) {
  assertPermission(ctx, "credit:reverse");
  const db = getDb();

  const reversal = await db.$transaction(async (tx) => {
    const original = await tx.creditTransaction.findFirst({
      where: {
        id: txId,
        customer: { stationId: ctx.stationId },
      },
      include: {
        reversedBy: { select: { id: true } },
      },
    });

    if (!original) {
      throw new NotFoundError("Credit transaction not found.");
    }
    if (original.txType === "REVERSAL") {
      throw new ConflictError("Cannot reverse a REVERSAL transaction.");
    }
    if (original.reversedBy) {
      throw new ConflictError("Transaction has already been reversed.");
    }

    const revEntry = await tx.creditTransaction.create({
      data: {
        customerId: original.customerId,
        txType: "REVERSAL",
        businessDate: original.businessDate,
        fuelType: original.fuelType,
        litres: original.litres,
        rate: original.rate,
        amount: original.amount,
        vehicleNo: original.vehicleNo,
        pumpId: original.pumpId,
        nozzleId: original.nozzleId,
        shiftInstanceId: original.shiftInstanceId,
        caId: original.caId,
        paymentMethod: original.paymentMethod,
        referenceNo: original.referenceNo,
        note: input.reason,
        reversesTxId: original.id,
        createdById: ctx.userId,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "CreditTransaction",
        entityId: revEntry.id,
        action: "REVERSAL",
        beforeState: {
          reversesTxId: original.id,
          originalType: original.txType,
          originalAmount: toNumber(original.amount),
        },
        afterState: {
          reversalId: revEntry.id,
          txType: "REVERSAL",
          amount: toNumber(revEntry.amount),
        },
        reason: input.reason,
      },
    });

    return revEntry;
  });

  return {
    id: reversal.id,
    customerId: reversal.customerId,
    type: reversal.txType,
    reversesTxId: reversal.reversesTxId,
    businessDate: formatDateOnly(reversal.businessDate),
    amount: round2(toNumber(reversal.amount)),
    reason: reversal.note,
    createdAt: reversal.createdAt.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// 7. Account Statement Slip
// ---------------------------------------------------------------------------

export async function getCustomerStatement(
  ctx: AuthContext,
  customerId: string,
  query: StatementQueryInput,
) {
  assertPermission(ctx, "credit:read");
  const db = getDb();
  const { from, to } = resolveStatementPeriod(query);

  const [station, customer] = await Promise.all([
    db.station.findUnique({
      where: { id: ctx.stationId },
      select: { name: true, address: true, phone: true, gstin: true },
    }),
    db.creditCustomer.findFirst({
      where: { id: customerId, stationId: ctx.stationId },
      include: {
        vehicles: { orderBy: { regNo: "asc" } },
        transactions: {
          orderBy: [{ businessDate: "asc" }, { createdAt: "asc" }],
          include: {
            reversesTx: { select: { txType: true } },
          },
        },
      },
    }),
  ]);

  if (!station) {
    throw new NotFoundError("Station not found.");
  }
  if (!customer) {
    throw new NotFoundError("Credit customer not found.");
  }

  let openingBalance = toNumber(customer.openingBalance);
  let fuelOnCredit = 0;
  let payments = 0;
  let lastPaymentAt: Date | null = null;
  let pendingSince: Date | null = null;
  let running = openingBalance;

  const rows: Array<{
    "#": number;
    date: string;
    particulars: string;
    qty: number | null;
    rate: number | null;
    debit: number;
    credit: number;
    balance: number;
  }> = [];

  for (const tx of customer.transactions) {
    const delta = signedTxDelta(tx);
    if (tx.txType === "PAYMENT") {
      if (!lastPaymentAt || tx.createdAt > lastPaymentAt) {
        lastPaymentAt = tx.createdAt;
      }
    }

    if (tx.businessDate < from) {
      openingBalance += delta;
      running += delta;
      continue;
    }

    if (tx.businessDate > to) {
      continue;
    }

    running = round2(running + delta);
    const debit = delta > 0 ? round2(delta) : 0;
    const credit = delta < 0 ? round2(Math.abs(delta)) : 0;

    if (tx.txType === "SALE") {
      fuelOnCredit += debit;
      if (!pendingSince) pendingSince = tx.businessDate;
    } else if (tx.txType === "PAYMENT") {
      payments += credit;
    }

    let particulars = tx.note ?? "";
    if (tx.txType === "SALE") {
      const parts = [tx.fuelType ?? "Fuel"];
      if (tx.vehicleNo) parts.push(tx.vehicleNo);
      if (tx.note) parts.push(tx.note);
      particulars = parts.join(" · ");
    } else if (tx.txType === "PAYMENT") {
      const parts = [`Payment (${tx.paymentMethod ?? "CASH"})`];
      if (tx.referenceNo) parts.push(tx.referenceNo);
      particulars = parts.join(" · ");
    } else {
      particulars = `Reversal${tx.note ? `: ${tx.note}` : ""}`;
    }

    rows.push({
      "#": rows.length + 1,
      date: formatDateOnly(tx.businessDate),
      particulars,
      qty: tx.litres != null ? round3(toNumber(tx.litres)) : null,
      rate: tx.rate != null ? round2(toNumber(tx.rate)) : null,
      debit,
      credit,
      balance: running,
    });
  }

  const totalPendingDue = round2(running);
  const nowDate = parseDateOnly(todayDateOnly());
  const daysPending =
    totalPendingDue > 0 && pendingSince
      ? Math.max(0, Math.floor((nowDate.getTime() - pendingSince.getTime()) / MS_PER_DAY))
      : 0;

  return {
    station: {
      name: station.name,
      address: station.address,
      phone: station.phone,
      gstin: station.gstin,
    },
    period: {
      from: formatDateOnly(from),
      to: formatDateOnly(to),
      issuedAt: new Date().toISOString(),
    },
    customer: {
      name: customer.businessName,
      contact: customer.contactPerson,
      phone: customer.phone,
      address: customer.address,
      vehicles: customer.vehicles.map((v) => v.regNo),
      creditLimit: round2(toNumber(customer.creditLimit)),
    },
    totalPendingDue,
    pendingSince: pendingSince ? formatDateOnly(pendingSince) : null,
    daysPending,
    summary: {
      openingBalance: round2(openingBalance),
      fuelOnCredit: round2(fuelOnCredit),
      payments: round2(payments),
      closingBalance: totalPendingDue,
    },
    rows,
    lastPaymentAt: lastPaymentAt ? lastPaymentAt.toISOString() : null,
  };
}

