import "server-only";

import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { NotFoundError } from "@/server/utils/errors";
import type {
  CreateReminderInput,
  ReminderPriorityValue,
  ReminderRecurrenceValue,
  ReminderTab,
  RemindersOverviewQueryInput,
  UpdateReminderStatusInput,
} from "./reminders.schema";

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getCurrentDateOnly(): string {
  return formatDateOnly(new Date());
}

const PRIORITY_RANK: Record<ReminderPriorityValue, number> = {
  HIGH: 0,
  MEDIUM: 1,
  LOW: 2,
};

export interface ReminderRowLike {
  id: string;
  stationId: string;
  assigneeId: string | null;
  title: string;
  description: string | null;
  category: string;
  dueDate: Date;
  dueTime: string | null;
  priority: ReminderPriorityValue;
  recurrence: ReminderRecurrenceValue;
  done: boolean;
  createdAt: Date;
  assignee?: { name: string } | null;
}

export type SerializedReminder = {
  id: string;
  title: string;
  description: string | null;
  category: string;
  dueDate: string;
  dueTime: string | null;
  dueAt: string;
  priority: ReminderPriorityValue;
  recurrence: ReminderRecurrenceValue;
  assigneeId: string | null;
  assignedTo: string;
  isCompleted: boolean;
  done: boolean;
  status: "OPEN" | "COMPLETED";
  isOverdue: boolean;
  createdAt: string;
};

export function serializeReminder(
  row: ReminderRowLike,
  todayDateStr: string,
): SerializedReminder {
  const dueDate = formatDateOnly(row.dueDate);
  const dueAt = row.dueTime ? `${dueDate}T${row.dueTime}:00` : `${dueDate}T00:00:00`;
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category: row.category,
    dueDate,
    dueTime: row.dueTime,
    dueAt,
    priority: row.priority,
    recurrence: row.recurrence,
    assigneeId: row.assigneeId,
    assignedTo: row.assignee?.name ?? "Owner",
    isCompleted: row.done,
    done: row.done,
    status: row.done ? "COMPLETED" : "OPEN",
    isOverdue: !row.done && dueDate < todayDateStr,
    createdAt: row.createdAt.toISOString(),
  };
}

function compareReminders(
  a: SerializedReminder,
  b: SerializedReminder,
  tab: ReminderTab,
): number {
  if (tab === "completed") {
    return b.dueAt.localeCompare(a.dueAt);
  }
  const dateCmp = a.dueDate.localeCompare(b.dueDate);
  if (dateCmp !== 0) return dateCmp;
  const timeCmp = (a.dueTime ?? "23:59").localeCompare(b.dueTime ?? "23:59");
  if (timeCmp !== 0) return timeCmp;
  return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
}

export function buildRemindersOverviewData(
  rows: ReadonlyArray<ReminderRowLike>,
  tab: ReminderTab,
  todayDateStr: string,
) {
  let openCount = 0;
  let dueTodayCount = 0;
  let completedCount = 0;

  const serialized = rows.map((row) => serializeReminder(row, todayDateStr));

  for (const item of serialized) {
    if (item.isCompleted) {
      completedCount += 1;
    } else {
      openCount += 1;
      if (item.dueDate <= todayDateStr) {
        dueTodayCount += 1;
      }
    }
  }

  const reminders = serialized
    .filter((item) => {
      switch (tab) {
        case "open":
          return !item.isCompleted;
        case "today":
          return !item.isCompleted && item.dueDate <= todayDateStr;
        case "upcoming":
          return !item.isCompleted && item.dueDate > todayDateStr;
        case "completed":
          return item.isCompleted;
      }
    })
    .sort((a, b) => compareReminders(a, b, tab));

  return {
    tab,
    date: todayDateStr,
    summary: {
      openCount,
      dueTodayCount,
      completedCount,
    },
    reminders,
  };
}

export async function getRemindersOverview(
  ctx: AuthContext,
  query: RemindersOverviewQueryInput,
) {
  assertPermission(ctx, "reminders:read");
  const db = getDb();

  const todayDateStr = query.date ?? getCurrentDateOnly();

  const rows = await db.reminder.findMany({
    where: { stationId: ctx.stationId },
    include: {
      assignee: { select: { name: true } },
    },
  });

  return buildRemindersOverviewData(rows, query.tab, todayDateStr);
}

export async function createReminder(
  ctx: AuthContext,
  input: CreateReminderInput,
) {
  assertPermission(ctx, "reminders:write");
  const db = getDb();

  const todayDateStr = getCurrentDateOnly();
  const dueDate = parseDateOnly(input.date);

  return db.$transaction(async (tx) => {
    let resolvedAssigneeId: string | null = null;
    if (input.assigneeId) {
      const employee = await tx.employee.findUnique({
        where: { id: input.assigneeId },
        select: { id: true, stationId: true },
      });
      if (!employee) {
        throw new NotFoundError("Assignee employee not found.");
      }
      assertSameStation(ctx, employee.stationId);
      resolvedAssigneeId = employee.id;
    }

    const created = await tx.reminder.create({
      data: {
        stationId: ctx.stationId,
        assigneeId: resolvedAssigneeId,
        title: input.title,
        description: input.description ?? null,
        category: input.category,
        dueDate,
        dueTime: input.time ?? null,
        priority: input.priority,
        recurrence: input.recurrence,
        done: false,
      },
      include: {
        assignee: { select: { name: true } },
      },
    });

    const result = serializeReminder(created, todayDateStr);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Reminder",
        entityId: created.id,
        action: "CREATE",
        afterState: result,
      },
    });

    return result;
  });
}

function resolveNextDoneState(input: UpdateReminderStatusInput): boolean {
  if (input.done !== undefined) return input.done;
  if (input.completed !== undefined) return input.completed;
  if (input.isCompleted !== undefined) return input.isCompleted;
  return input.status === "COMPLETED";
}

export async function updateReminderStatus(
  ctx: AuthContext,
  id: string,
  input: UpdateReminderStatusInput,
) {
  assertPermission(ctx, "reminders:write");
  const db = getDb();

  const todayDateStr = getCurrentDateOnly();
  const nextDone = resolveNextDoneState(input);

  return db.$transaction(async (tx) => {
    const existing = await tx.reminder.findUnique({
      where: { id },
      include: { assignee: { select: { name: true } } },
    });
    if (!existing) {
      throw new NotFoundError("Reminder not found.");
    }
    assertSameStation(ctx, existing.stationId);

    const beforeState = serializeReminder(existing, todayDateStr);

    const updated = await tx.reminder.update({
      where: { id },
      data: { done: nextDone },
      include: { assignee: { select: { name: true } } },
    });

    const afterState = serializeReminder(updated, todayDateStr);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Reminder",
        entityId: updated.id,
        action: "UPDATE_STATUS",
        beforeState,
        afterState,
      },
    });

    return afterState;
  });
}

