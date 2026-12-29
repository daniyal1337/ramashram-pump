import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { NotFoundError } from "@/server/utils/errors";
import type {
  CreateDigitalPaymentInput,
  DigitalPaymentChannelInput,
  DigitalPaymentsQueryInput,
  DigitalPaymentsViewMode,
} from "./digital-payments.schema";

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

function getCurrentMonth(): string {
  return getCurrentDateOnly().slice(0, 7);
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d.getTime());
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

export interface PeriodRange {
  mode: DigitalPaymentsViewMode;
  startDate: string;
  endDate: string;
  label: string;
}

export function resolveDigitalPaymentsPeriod(
  query: Pick<DigitalPaymentsQueryInput, "mode" | "date" | "month">,
): PeriodRange {
  const mode = query.mode ?? "monthly";

  if (mode === "daily") {
    const target = query.date ?? getCurrentDateOnly();
    return {
      mode,
      startDate: target,
      endDate: target,
      label: target,
    };
  }

  if (mode === "weekly") {
    const anchor = parseDateOnly(query.date ?? getCurrentDateOnly());
    // Monday-based week: Sun(0) -> 6, Mon(1) -> 0, ..., Sat(6) -> 5
    const dayOfWeek = anchor.getUTCDay();
    const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
    const start = addDays(anchor, diffToMonday);
    const end = addDays(start, 6);
    const startDate = formatDateOnly(start);
    const endDate = formatDateOnly(end);
    return {
      mode,
      startDate,
      endDate,
      label: `${startDate} to ${endDate}`,
    };
  }

  // monthly
  const monthStr = query.month ?? (query.date ? query.date.slice(0, 7) : getCurrentMonth());
  const [yearStr, mStr] = monthStr.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(mStr) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 0));
  const startDate = formatDateOnly(start);
  const endDate = formatDateOnly(end);
  const label = `${MONTH_NAMES[monthIndex] ?? monthStr} ${year}`;
  return {
    mode,
    startDate,
    endDate,
    label,
  };
}

export interface ChannelSummary {
  amount: number;
  count: number;
  sharePercent: number;
}

export interface DateBreakdownRow {
  date: string;
  paytm: number;
  xtraPower: number;
  iciciPinelabs: number;
  misc: number;
  total: number;
}

export interface ShiftBreakdownRow {
  shiftNumber: 1 | 2 | 3;
  paytm: number;
  xtraPower: number;
  iciciPinelabs: number;
  misc: number;
  total: number;
}

export interface BreakdownTotals {
  paytm: number;
  xtraPower: number;
  iciciPinelabs: number;
  misc: number;
  total: number;
}

type ChannelKey = "paytm" | "xtraPower" | "iciciPinelabs" | "misc";

function channelKey(channel: DigitalPaymentChannelInput): ChannelKey {
  switch (channel) {
    case "PAYTM":
      return "paytm";
    case "XTRA_POWER":
      return "xtraPower";
    case "ICICI_PINELABS":
      return "iciciPinelabs";
    case "MISC":
      return "misc";
  }
}

export function buildDigitalPaymentsAggregates(
  period: PeriodRange,
  rows: ReadonlyArray<{
    businessDate: Date;
    shiftNumber: number | null;
    channel: DigitalPaymentChannelInput;
    amount: number;
  }>,
): {
  summary: {
    totalAmount: number;
    entryCount: number;
    channels: {
      paytm: ChannelSummary;
      xtraPower: ChannelSummary;
      iciciPinelabs: ChannelSummary;
      misc: ChannelSummary;
    };
  };
  breakdown: {
    rows: DateBreakdownRow[] | ShiftBreakdownRow[];
    totals: BreakdownTotals;
  };
} {
  const totals: BreakdownTotals = {
    paytm: 0,
    xtraPower: 0,
    iciciPinelabs: 0,
    misc: 0,
    total: 0,
  };

  const counts = {
    paytm: 0,
    xtraPower: 0,
    iciciPinelabs: 0,
    misc: 0,
  };

  if (period.mode === "daily") {
    const shiftBuckets: Record<1 | 2 | 3, ShiftBreakdownRow> = {
      1: { shiftNumber: 1, paytm: 0, xtraPower: 0, iciciPinelabs: 0, misc: 0, total: 0 },
      2: { shiftNumber: 2, paytm: 0, xtraPower: 0, iciciPinelabs: 0, misc: 0, total: 0 },
      3: { shiftNumber: 3, paytm: 0, xtraPower: 0, iciciPinelabs: 0, misc: 0, total: 0 },
    };

    for (const row of rows) {
      const key = channelKey(row.channel);
      const amt = round2(row.amount);
      totals[key] = round2(totals[key] + amt);
      totals.total = round2(totals.total + amt);
      counts[key] += 1;

      if (row.shiftNumber === 1 || row.shiftNumber === 2 || row.shiftNumber === 3) {
        const bucket = shiftBuckets[row.shiftNumber];
        bucket[key] = round2(bucket[key] + amt);
        bucket.total = round2(bucket.total + amt);
      }
    }

    const totalAmount = totals.total;
    const share = (v: number) =>
      totalAmount > 0 ? round2((v / totalAmount) * 100) : 0;

    return {
      summary: {
        totalAmount,
        entryCount: rows.length,
        channels: {
          paytm: { amount: totals.paytm, count: counts.paytm, sharePercent: share(totals.paytm) },
          xtraPower: { amount: totals.xtraPower, count: counts.xtraPower, sharePercent: share(totals.xtraPower) },
          iciciPinelabs: { amount: totals.iciciPinelabs, count: counts.iciciPinelabs, sharePercent: share(totals.iciciPinelabs) },
          misc: { amount: totals.misc, count: counts.misc, sharePercent: share(totals.misc) },
        },
      },
      breakdown: {
        rows: [shiftBuckets[1], shiftBuckets[2], shiftBuckets[3]],
        totals,
      },
    };
  }

  // monthly / weekly -> date-wise breakdown
  const dateMap = new Map<string, DateBreakdownRow>();
  let cursor = parseDateOnly(period.startDate);
  const end = parseDateOnly(period.endDate);
  while (cursor <= end) {
    const dateStr = formatDateOnly(cursor);
    dateMap.set(dateStr, {
      date: dateStr,
      paytm: 0,
      xtraPower: 0,
      iciciPinelabs: 0,
      misc: 0,
      total: 0,
    });
    cursor = addDays(cursor, 1);
  }

  for (const row of rows) {
    const key = channelKey(row.channel);
    const amt = round2(row.amount);
    totals[key] = round2(totals[key] + amt);
    totals.total = round2(totals.total + amt);
    counts[key] += 1;

    const dateStr = formatDateOnly(row.businessDate);
    let bucket = dateMap.get(dateStr);
    if (!bucket) {
      bucket = {
        date: dateStr,
        paytm: 0,
        xtraPower: 0,
        iciciPinelabs: 0,
        misc: 0,
        total: 0,
      };
      dateMap.set(dateStr, bucket);
    }
    bucket[key] = round2(bucket[key] + amt);
    bucket.total = round2(bucket.total + amt);
  }

  const totalAmount = totals.total;
  const share = (v: number) =>
    totalAmount > 0 ? round2((v / totalAmount) * 100) : 0;

  return {
    summary: {
      totalAmount,
      entryCount: rows.length,
      channels: {
        paytm: { amount: totals.paytm, count: counts.paytm, sharePercent: share(totals.paytm) },
        xtraPower: { amount: totals.xtraPower, count: counts.xtraPower, sharePercent: share(totals.xtraPower) },
        iciciPinelabs: { amount: totals.iciciPinelabs, count: counts.iciciPinelabs, sharePercent: share(totals.iciciPinelabs) },
        misc: { amount: totals.misc, count: counts.misc, sharePercent: share(totals.misc) },
      },
    },
    breakdown: {
      rows: Array.from(dateMap.values()).sort((a, b) =>
        a.date.localeCompare(b.date),
      ),
      totals,
    },
  };
}

export async function getDigitalPaymentsOverview(
  ctx: AuthContext,
  query: DigitalPaymentsQueryInput,
) {
  assertPermission(ctx, "sales:read");
  const db = getDb();
  const period = resolveDigitalPaymentsPeriod(query);

  const where: Prisma.DigitalPaymentWhereInput = {
    stationId: ctx.stationId,
    businessDate: {
      gte: parseDateOnly(period.startDate),
      lte: parseDateOnly(period.endDate),
    },
    ...(query.channel ? { channel: query.channel } : {}),
  };

  const [allRecords, caOptions] = await Promise.all([
    db.digitalPayment.findMany({
      where,
      include: {
        ca: { select: { id: true, name: true, empCode: true } },
      },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    }),
    db.employee.findMany({
      where: {
        stationId: ctx.stationId,
        role: "CA",
        status: "ACTIVE",
      },
      select: { id: true, name: true, empCode: true },
      orderBy: { name: "asc" },
    }),
  ]);

  const aggregates = buildDigitalPaymentsAggregates(
    period,
    allRecords.map((r) => ({
      businessDate: r.businessDate,
      shiftNumber: r.shiftNumber,
      channel: r.channel,
      amount: toNumber(r.amount),
    })),
  );

  const entries = allRecords.slice(0, 300).map((r) => ({
    id: r.id,
    paidAt: r.paidAt.toISOString(),
    channel: r.channel,
    shiftNumber: r.shiftNumber,
    ca: r.ca
      ? { id: r.ca.id, name: r.ca.name, empCode: r.ca.empCode }
      : null,
    referenceNo: r.referenceNo,
    note: r.note,
    amount: round2(toNumber(r.amount)),
  }));

  return {
    period,
    summary: aggregates.summary,
    breakdown: aggregates.breakdown,
    entries,
    totalEntriesCount: allRecords.length,
    caOptions,
  };
}

export async function createDigitalPayment(
  ctx: AuthContext,
  input: CreateDigitalPaymentInput,
) {
  assertPermission(ctx, "sales:settlement_edit");
  const db = getDb();

  const businessDate = parseDateOnly(input.date);
  const timePart = input.time ? `${input.time}:00.000Z` : "00:00:00.000Z";
  const paidAt = new Date(`${input.date}T${timePart}`);

  return db.$transaction(async (tx) => {
    if (input.caId) {
      const ca = await tx.employee.findFirst({
        where: {
          id: input.caId,
          stationId: ctx.stationId,
        },
        select: { id: true },
      });
      if (!ca) {
        throw new NotFoundError("CA employee not found in this station.");
      }
    }

    const created = await tx.digitalPayment.create({
      data: {
        stationId: ctx.stationId,
        caId: input.caId ?? null,
        businessDate,
        paidAt,
        shiftNumber: input.shiftNumber ?? null,
        channel: input.channel,
        amount: new Prisma.Decimal(round2(input.amount)),
        referenceNo: input.referenceNo ?? null,
        note: input.note ?? null,
        createdById: ctx.userId,
      },
      include: {
        ca: { select: { id: true, name: true, empCode: true } },
      },
    });

    const result = {
      id: created.id,
      businessDate: formatDateOnly(created.businessDate),
      paidAt: created.paidAt.toISOString(),
      channel: created.channel,
      shiftNumber: created.shiftNumber,
      amount: round2(toNumber(created.amount)),
      ca: created.ca
        ? { id: created.ca.id, name: created.ca.name, empCode: created.ca.empCode }
        : null,
      referenceNo: created.referenceNo,
      note: created.note,
    };

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "DigitalPayment",
        entityId: created.id,
        action: "CREATE",
        afterState: result,
      },
    });

    return result;
  });
}

export async function deleteDigitalPayment(
  ctx: AuthContext,
  id: string,
) {
  assertPermission(ctx, "sales:settlement_edit");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.digitalPayment.findUnique({
      where: { id },
      include: {
        ca: { select: { id: true, name: true, empCode: true } },
      },
    });

    if (!existing) {
      throw new NotFoundError("Digital payment not found.");
    }
    assertSameStation(ctx, existing.stationId);

    const beforeState = {
      id: existing.id,
      businessDate: formatDateOnly(existing.businessDate),
      paidAt: existing.paidAt.toISOString(),
      channel: existing.channel,
      shiftNumber: existing.shiftNumber,
      amount: round2(toNumber(existing.amount)),
      ca: existing.ca
        ? {
            id: existing.ca.id,
            name: existing.ca.name,
            empCode: existing.ca.empCode,
          }
        : null,
      referenceNo: existing.referenceNo,
      note: existing.note,
    };

    await tx.digitalPayment.delete({ where: { id } });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "DigitalPayment",
        entityId: existing.id,
        action: "DELETE",
        beforeState,
      },
    });

    return { deleted: true, id: existing.id };
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportDigitalPaymentsCsv(
  ctx: AuthContext,
  query: DigitalPaymentsQueryInput,
): Promise<{ filename: string; csv: string }> {
  assertPermission(ctx, "reports:export");
  const db = getDb();
  const period = resolveDigitalPaymentsPeriod(query);

  const where: Prisma.DigitalPaymentWhereInput = {
    stationId: ctx.stationId,
    businessDate: {
      gte: parseDateOnly(period.startDate),
      lte: parseDateOnly(period.endDate),
    },
    ...(query.channel ? { channel: query.channel } : {}),
  };

  const records = await db.digitalPayment.findMany({
    where,
    select: {
      businessDate: true,
      shiftNumber: true,
      channel: true,
      amount: true,
    },
    orderBy: [{ businessDate: "asc" }, { paidAt: "asc" }],
  });

  const aggregates = buildDigitalPaymentsAggregates(
    period,
    records.map((r) => ({
      businessDate: r.businessDate,
      shiftNumber: r.shiftNumber,
      channel: r.channel,
      amount: toNumber(r.amount),
    })),
  );

  const header =
    period.mode === "daily"
      ? ["Shift", "Paytm", "Xtra Power", "ICICI Pinelabs", "Misc", "Total"]
      : ["Date", "Paytm", "Xtra Power", "ICICI Pinelabs", "Misc", "Total"];

  const lines: string[] = [header.join(",")];

  if (period.mode === "daily") {
    for (const row of aggregates.breakdown.rows as ShiftBreakdownRow[]) {
      lines.push(
        [
          `Shift ${row.shiftNumber}`,
          row.paytm.toFixed(2),
          row.xtraPower.toFixed(2),
          row.iciciPinelabs.toFixed(2),
          row.misc.toFixed(2),
          row.total.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }
  } else {
    for (const row of aggregates.breakdown.rows as DateBreakdownRow[]) {
      lines.push(
        [
          row.date,
          row.paytm.toFixed(2),
          row.xtraPower.toFixed(2),
          row.iciciPinelabs.toFixed(2),
          row.misc.toFixed(2),
          row.total.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(","),
      );
    }
  }

  const t = aggregates.breakdown.totals;
  lines.push(
    [
      "TOTAL",
      t.paytm.toFixed(2),
      t.xtraPower.toFixed(2),
      t.iciciPinelabs.toFixed(2),
      t.misc.toFixed(2),
      t.total.toFixed(2),
    ]
      .map(escapeCsvCell)
      .join(","),
  );

  const channelSuffix = query.channel ? `-${query.channel.toLowerCase()}` : "";
  const filename = `digital-payments-${period.mode}-${period.startDate}${channelSuffix}.csv`;

  return {
    filename,
    csv: lines.join("\n"),
  };
}

