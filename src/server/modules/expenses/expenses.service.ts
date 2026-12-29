import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { NotFoundError } from "@/server/utils/errors";
import {
  EXPENSE_CATEGORIES,
  type CreateExpenseInput,
  type ExpenseCategory,
  type ExpensesOverviewQueryInput,
  type UpdateExpenseInput,
} from "./expenses.schema";

const EXPENSE_SOURCE_REF_TYPE = "EXPENSE";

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

function getCurrentDateOnly(): string {
  return formatDateOnly(new Date());
}

function serializeExpense(row: {
  id: string;
  businessDate: Date;
  description: string;
  category: string;
  method: string;
  paidBy: string | null;
  note: string | null;
  receiptUrl: string | null;
  hasReceipt: boolean;
  amount: Prisma.Decimal | number;
  createdAt: Date;
}) {
  return {
    id: row.id,
    businessDate: formatDateOnly(row.businessDate),
    description: row.description,
    category: row.category,
    method: row.method,
    paidBy: row.paidBy,
    note: row.note,
    receiptUrl: row.receiptUrl,
    hasReceipt: row.hasReceipt,
    amount: round2(toNumber(row.amount)),
    createdAt: row.createdAt.toISOString(),
  };
}

export interface ExpenseCategorySummary {
  category: ExpenseCategory;
  amount: number;
  count: number;
}

export function buildExpenseAggregates(
  allExpenses: ReadonlyArray<{
    businessDate: Date;
    category: string;
    method: string;
    hasReceipt: boolean;
    amount: number;
  }>,
  todayDateStr: string,
): {
  summary: {
    todayAmount: number;
    todayCount: number;
    totalAmount: number;
    totalCount: number;
    cashExpensesAmount: number;
    withReceiptsCount: number;
    totalForReceiptsCount: number;
    missingReceiptsCount: number;
  };
  byCategory: ExpenseCategorySummary[];
} {
  let todayAmount = 0;
  let todayCount = 0;
  let totalAmount = 0;
  let cashExpensesAmount = 0;
  let withReceiptsCount = 0;

  const categoryTotals = new Map<string, { amount: number; count: number }>();
  for (const cat of EXPENSE_CATEGORIES) {
    categoryTotals.set(cat, { amount: 0, count: 0 });
  }

  for (const row of allExpenses) {
    const amt = round2(row.amount);
    totalAmount = round2(totalAmount + amt);

    if (formatDateOnly(row.businessDate) === todayDateStr) {
      todayAmount = round2(todayAmount + amt);
      todayCount += 1;
    }

    if (row.method === "CASH") {
      cashExpensesAmount = round2(cashExpensesAmount + amt);
    }

    if (row.hasReceipt) {
      withReceiptsCount += 1;
    }

    const bucket = categoryTotals.get(row.category);
    if (bucket) {
      bucket.amount = round2(bucket.amount + amt);
      bucket.count += 1;
    }
  }

  const totalCount = allExpenses.length;
  const byCategory: ExpenseCategorySummary[] = EXPENSE_CATEGORIES.map((category) => {
    const bucket = categoryTotals.get(category) ?? { amount: 0, count: 0 };
    return {
      category,
      amount: bucket.amount,
      count: bucket.count,
    };
  });

  return {
    summary: {
      todayAmount,
      todayCount,
      totalAmount,
      totalCount,
      cashExpensesAmount,
      withReceiptsCount,
      totalForReceiptsCount: totalCount,
      missingReceiptsCount: totalCount - withReceiptsCount,
    },
    byCategory,
  };
}

export async function getExpensesOverview(
  ctx: AuthContext,
  query: ExpensesOverviewQueryInput,
) {
  assertPermission(ctx, "expenses:read");
  const db = getDb();

  const todayDateStr = query.businessDate ?? getCurrentDateOnly();
  const searchTerm = (query.search ?? "").trim();

  const filteredWhere: Prisma.ExpenseWhereInput = {
    stationId: ctx.stationId,
    ...(query.category ? { category: query.category } : {}),
    ...(query.method ? { method: query.method } : {}),
    ...(searchTerm
      ? {
          OR: [
            { description: { contains: searchTerm } },
            { paidBy: { contains: searchTerm } },
            { note: { contains: searchTerm } },
          ],
        }
      : {}),
  };

  const [allExpenses, filteredExpenses] = await Promise.all([
    db.expense.findMany({
      where: { stationId: ctx.stationId },
      select: {
        businessDate: true,
        category: true,
        method: true,
        hasReceipt: true,
        amount: true,
      },
    }),
    db.expense.findMany({
      where: filteredWhere,
      orderBy: [{ businessDate: "desc" }, { createdAt: "desc" }],
    }),
  ]);

  const aggregates = buildExpenseAggregates(
    allExpenses.map((row) => ({
      businessDate: row.businessDate,
      category: row.category,
      method: row.method,
      hasReceipt: row.hasReceipt,
      amount: toNumber(row.amount),
    })),
    todayDateStr,
  );

  return {
    summary: aggregates.summary,
    byCategory: aggregates.byCategory,
    expenses: filteredExpenses.map(serializeExpense),
  };
}

export async function createExpense(
  ctx: AuthContext,
  input: CreateExpenseInput,
) {
  assertPermission(ctx, "expenses:write");
  const db = getDb();

  const businessDateStr = input.businessDate ?? getCurrentDateOnly();
  const businessDate = parseDateOnly(businessDateStr);
  const amount = round2(input.amount);
  const receiptUrl =
    input.receiptUrl && input.receiptUrl.trim() !== ""
      ? input.receiptUrl.trim()
      : null;
  const hasReceipt = receiptUrl !== null;
  const paidBy =
    input.paidBy && input.paidBy.trim() !== ""
      ? input.paidBy.trim()
      : ctx.fullName || "Owner";

  return db.$transaction(async (tx) => {
    const created = await tx.expense.create({
      data: {
        stationId: ctx.stationId,
        businessDate,
        category: input.category,
        description: input.description,
        amount: new Prisma.Decimal(amount),
        method: input.method,
        paidBy,
        note: input.note ?? null,
        receiptUrl,
        hasReceipt,
      },
    });

    if (input.method === "CASH") {
      await tx.cashDrawerEntry.create({
        data: {
          stationId: ctx.stationId,
          businessDate,
          entryType: "CASH_EXPENSE",
          amount: new Prisma.Decimal(-amount),
          sourceRefType: EXPENSE_SOURCE_REF_TYPE,
          sourceRefId: created.id,
          note: `${input.category}: ${input.description}`,
          createdById: ctx.userId,
        },
      });
    }

    const result = serializeExpense(created);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Expense",
        entityId: created.id,
        action: "CREATE",
        afterState: result,
      },
    });

    return result;
  });
}

export async function updateExpense(
  ctx: AuthContext,
  id: string,
  input: UpdateExpenseInput,
) {
  assertPermission(ctx, "expenses:write");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.expense.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Expense not found.");
    }
    assertSameStation(ctx, existing.stationId);

    const beforeState = serializeExpense(existing);

    const nextMethod = input.method ?? existing.method;
    const nextAmount =
      input.amount !== undefined ? round2(input.amount) : round2(toNumber(existing.amount));
    const nextBusinessDate = input.businessDate
      ? parseDateOnly(input.businessDate)
      : existing.businessDate;
    const nextCategory = input.category ?? existing.category;
    const nextDescription = input.description ?? existing.description;
    const nextPaidBy =
      input.paidBy !== undefined ? input.paidBy : existing.paidBy;
    const nextNote = input.note !== undefined ? input.note : existing.note;
    const nextReceiptUrl =
      input.receiptUrl !== undefined
        ? input.receiptUrl && input.receiptUrl.trim() !== ""
          ? input.receiptUrl.trim()
          : null
        : existing.receiptUrl;
    const nextHasReceipt = nextReceiptUrl !== null;

    const updated = await tx.expense.update({
      where: { id },
      data: {
        category: nextCategory,
        description: nextDescription,
        amount: new Prisma.Decimal(nextAmount),
        method: nextMethod,
        paidBy: nextPaidBy,
        businessDate: nextBusinessDate,
        note: nextNote,
        receiptUrl: nextReceiptUrl,
        hasReceipt: nextHasReceipt,
      },
    });

    const cashImpactChanged =
      existing.method !== nextMethod ||
      round2(toNumber(existing.amount)) !== nextAmount;

    if (cashImpactChanged) {
      // Find any unreversed original CASH_EXPENSE drawer entry for this expense
      const originalCashEntry = await tx.cashDrawerEntry.findFirst({
        where: {
          stationId: ctx.stationId,
          sourceRefType: EXPENSE_SOURCE_REF_TYPE,
          sourceRefId: existing.id,
          entryType: "CASH_EXPENSE",
          reversedBy: null,
        },
        orderBy: { createdAt: "desc" },
      });

      if (originalCashEntry) {
        await tx.cashDrawerEntry.create({
          data: {
            stationId: ctx.stationId,
            businessDate: originalCashEntry.businessDate,
            entryType: "REVERSAL",
            amount: new Prisma.Decimal(round2(-toNumber(originalCashEntry.amount))),
            reversesEntryId: originalCashEntry.id,
            sourceRefType: EXPENSE_SOURCE_REF_TYPE,
            sourceRefId: existing.id,
            note: `Reversal for updated expense: ${existing.description}`,
            createdById: ctx.userId,
          },
        });
      }

      if (nextMethod === "CASH") {
        await tx.cashDrawerEntry.create({
          data: {
            stationId: ctx.stationId,
            businessDate: nextBusinessDate,
            entryType: "CASH_EXPENSE",
            amount: new Prisma.Decimal(-nextAmount),
            sourceRefType: EXPENSE_SOURCE_REF_TYPE,
            sourceRefId: updated.id,
            note: `${nextCategory}: ${nextDescription}`,
            createdById: ctx.userId,
          },
        });
      }
    }

    const afterState = serializeExpense(updated);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Expense",
        entityId: updated.id,
        action: "UPDATE",
        beforeState,
        afterState,
      },
    });

    return afterState;
  });
}

export async function deleteExpense(
  ctx: AuthContext,
  id: string,
) {
  assertPermission(ctx, "expenses:write");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.expense.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError("Expense not found.");
    }
    assertSameStation(ctx, existing.stationId);

    const beforeState = serializeExpense(existing);

    // Never DELETE/UPDATE posted cash_drawer_entries: post a compensating reversal
    const originalCashEntry = await tx.cashDrawerEntry.findFirst({
      where: {
        stationId: ctx.stationId,
        sourceRefType: EXPENSE_SOURCE_REF_TYPE,
        sourceRefId: existing.id,
        entryType: "CASH_EXPENSE",
        reversedBy: null,
      },
      orderBy: { createdAt: "desc" },
    });

    if (originalCashEntry) {
      await tx.cashDrawerEntry.create({
        data: {
          stationId: ctx.stationId,
          businessDate: originalCashEntry.businessDate,
          entryType: "REVERSAL",
          amount: new Prisma.Decimal(round2(-toNumber(originalCashEntry.amount))),
          reversesEntryId: originalCashEntry.id,
          sourceRefType: EXPENSE_SOURCE_REF_TYPE,
          sourceRefId: existing.id,
          note: `Reversal for deleted expense: ${existing.description}`,
          createdById: ctx.userId,
        },
      });
    }

    await tx.expense.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Expense",
        entityId: existing.id,
        action: "DELETE",
        beforeState,
      },
    });

    return { deleted: true, id: existing.id };
  });
}

