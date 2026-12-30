import "server-only";

import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  hasPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { ForbiddenError, NotFoundError } from "@/server/utils/errors";
import type {
  CreateTaskInput,
  CreateTaskUpdateInput,
  TasksOverviewQueryInput,
  UpdateTaskStatusInput,
} from "./tasks.schema";

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getCurrentDateOnly(): string {
  return formatDateOnly(new Date());
}

export interface TaskUpdateRowLike {
  id: string;
  taskId: string;
  comment: string | null;
  photoUrl: string | null;
  updatedById: string;
  createdAt: Date;
  updatedBy?: { id: string; fullName: string } | null;
}

export interface TaskRowLike {
  id: string;
  stationId: string;
  assigneeId: string | null;
  businessDate: Date;
  title: string;
  dueTime: string | null;
  done: boolean;
  doneAt: Date | null;
  createdAt: Date;
  assignee?: { id: string; name: string; empCode: string; role: string } | null;
  updates?: ReadonlyArray<TaskUpdateRowLike>;
}

export interface AssigneeOptionRowLike {
  id: string;
  name: string;
  empCode: string;
  role: string;
  designation: string;
}

export type SerializedTaskUpdate = {
  id: string;
  taskId: string;
  comment: string | null;
  photoUrl: string | null;
  updatedById: string;
  updatedByName: string | null;
  createdAt: string;
};

export type SerializedTask = {
  id: string;
  title: string;
  date: string;
  dueTime: string | null;
  assigneeId: string | null;
  assignedTo: {
    id: string;
    name: string;
    empCode: string;
    role: string;
  } | null;
  isCompleted: boolean;
  done: boolean;
  status: "PENDING" | "COMPLETED";
  completedAt: string | null;
  doneAt: string | null;
  comment: string | null;
  photoUrls: string[];
  photoCount: number;
  updates: SerializedTaskUpdate[];
  createdAt: string;
};

export function serializeTaskUpdate(
  row: TaskUpdateRowLike,
): SerializedTaskUpdate {
  return {
    id: row.id,
    taskId: row.taskId,
    comment: row.comment,
    photoUrl: row.photoUrl,
    updatedById: row.updatedById,
    updatedByName: row.updatedBy?.fullName ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function serializeTask(row: TaskRowLike): SerializedTask {
  const updates = (row.updates ?? []).map(serializeTaskUpdate);
  const photoUrls = updates
    .map((u) => u.photoUrl)
    .filter((url): url is string => Boolean(url));
  const latestCommentUpdate = [...updates]
    .reverse()
    .find((u) => u.comment !== null && u.comment.trim().length > 0);

  return {
    id: row.id,
    title: row.title,
    date: formatDateOnly(row.businessDate),
    dueTime: row.dueTime,
    assigneeId: row.assigneeId,
    assignedTo: row.assignee
      ? {
          id: row.assignee.id,
          name: row.assignee.name,
          empCode: row.assignee.empCode,
          role: row.assignee.role,
        }
      : null,
    isCompleted: row.done,
    done: row.done,
    status: row.done ? "COMPLETED" : "PENDING",
    completedAt: row.doneAt ? row.doneAt.toISOString() : null,
    doneAt: row.doneAt ? row.doneAt.toISOString() : null,
    comment: latestCommentUpdate?.comment ?? null,
    photoUrls,
    photoCount: photoUrls.length,
    updates,
    createdAt: row.createdAt.toISOString(),
  };
}

function compareTasks(a: SerializedTask, b: SerializedTask): number {
  const timeCmp = (a.dueTime ?? "23:59").localeCompare(b.dueTime ?? "23:59");
  if (timeCmp !== 0) return timeCmp;
  return a.createdAt.localeCompare(b.createdAt);
}

export function buildTasksOverviewData(
  rows: ReadonlyArray<TaskRowLike>,
  assigneeOptions: ReadonlyArray<AssigneeOptionRowLike>,
  dateStr: string,
) {
  const tasks = rows.map(serializeTask).sort(compareTasks);

  let completedCount = 0;
  let updatesAndPhotosCount = 0;

  for (const task of tasks) {
    if (task.isCompleted) {
      completedCount += 1;
    }
    updatesAndPhotosCount += task.updates.length;
  }

  const totalCount = tasks.length;
  const pendingCount = totalCount - completedCount;
  const completionPercent =
    totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

  return {
    date: dateStr,
    summary: {
      completedCount,
      totalCount,
      completionPercent,
      pendingCount,
      updatesAndPhotosCount,
    },
    tasks,
    assigneeOptions: assigneeOptions.map((emp) => ({
      id: emp.id,
      name: emp.name,
      empCode: emp.empCode,
      role: emp.role,
      designation: emp.designation,
    })),
  };
}

function assertCanMutateTask(
  ctx: AuthContext,
  task: { stationId: string; assigneeId: string | null },
): void {
  assertSameStation(ctx, task.stationId);
  if (hasPermission(ctx.role, "tasks:assign")) {
    return;
  }
  assertPermission(ctx, "tasks:update_own");
  if (!ctx.employeeId || task.assigneeId !== ctx.employeeId) {
    throw new ForbiddenError("You can only update your own assigned tasks.");
  }
}

export async function getTasksOverview(
  ctx: AuthContext,
  query: TasksOverviewQueryInput,
) {
  const canReadAll = hasPermission(ctx.role, "tasks:read_all");
  const canReadSelf = hasPermission(ctx.role, "tasks:read_self");

  if (!canReadAll && !canReadSelf) {
    throw new ForbiddenError(
      `Role ${ctx.role} lacks permission to read tasks.`,
    );
  }

  const db = getDb();
  const dateStr = query.date ?? getCurrentDateOnly();
  const businessDate = parseDateOnly(dateStr);

  // If CA (only read_self) and has no linked employeeId, return empty set
  if (!canReadAll && !ctx.employeeId) {
    return buildTasksOverviewData([], [], dateStr);
  }

  const whereClause = canReadAll
    ? { stationId: ctx.stationId, businessDate }
    : {
        stationId: ctx.stationId,
        businessDate,
        assigneeId: ctx.employeeId!,
      };

  const [rows, assigneeOptions] = await Promise.all([
    db.dailyTask.findMany({
      where: whereClause,
      include: {
        assignee: {
          select: { id: true, name: true, empCode: true, role: true },
        },
        updates: {
          orderBy: { createdAt: "asc" },
          include: {
            updatedBy: { select: { id: true, fullName: true } },
          },
        },
      },
    }),
    db.employee.findMany({
      where: { stationId: ctx.stationId, status: "ACTIVE" },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        empCode: true,
        role: true,
        designation: true,
      },
    }),
  ]);

  return buildTasksOverviewData(rows, assigneeOptions, dateStr);
}

export async function createTask(ctx: AuthContext, input: CreateTaskInput) {
  assertPermission(ctx, "tasks:assign");
  const db = getDb();

  const dateStr = input.date ?? getCurrentDateOnly();
  const businessDate = parseDateOnly(dateStr);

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
    } else if (input.assignedTo) {
      const employee = await tx.employee.findFirst({
        where: {
          stationId: ctx.stationId,
          status: "ACTIVE",
          name: input.assignedTo,
        },
        select: { id: true },
      });
      if (!employee) {
        throw new NotFoundError(
          `Assignee employee '${input.assignedTo}' not found.`,
        );
      }
      resolvedAssigneeId = employee.id;
    }

    const created = await tx.dailyTask.create({
      data: {
        stationId: ctx.stationId,
        assigneeId: resolvedAssigneeId,
        businessDate,
        title: input.title,
        dueTime: input.dueTime ?? null,
        done: false,
        doneAt: null,
      },
      include: {
        assignee: {
          select: { id: true, name: true, empCode: true, role: true },
        },
        updates: {
          orderBy: { createdAt: "asc" },
          include: {
            updatedBy: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    const result = serializeTask(created);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "DailyTask",
        entityId: created.id,
        action: "CREATE",
        afterState: result,
      },
    });

    return result;
  });
}

function resolveNextDoneState(input: UpdateTaskStatusInput): boolean {
  if (input.done !== undefined) return input.done;
  if (input.completed !== undefined) return input.completed;
  if (input.isCompleted !== undefined) return input.isCompleted;
  return input.status === "COMPLETED";
}

export async function updateTaskStatus(
  ctx: AuthContext,
  id: string,
  input: UpdateTaskStatusInput,
) {
  const db = getDb();
  const nextDone = resolveNextDoneState(input);

  return db.$transaction(async (tx) => {
    const existing = await tx.dailyTask.findUnique({
      where: { id },
      include: {
        assignee: {
          select: { id: true, name: true, empCode: true, role: true },
        },
        updates: {
          orderBy: { createdAt: "asc" },
          include: {
            updatedBy: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundError("Task not found.");
    }

    assertCanMutateTask(ctx, existing);

    const beforeState = serializeTask(existing);

    const updated = await tx.dailyTask.update({
      where: { id },
      data: {
        done: nextDone,
        doneAt: nextDone ? new Date() : null,
      },
      include: {
        assignee: {
          select: { id: true, name: true, empCode: true, role: true },
        },
        updates: {
          orderBy: { createdAt: "asc" },
          include: {
            updatedBy: { select: { id: true, fullName: true } },
          },
        },
      },
    });

    const afterState = serializeTask(updated);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "DailyTask",
        entityId: updated.id,
        action: "UPDATE_STATUS",
        beforeState,
        afterState,
      },
    });

    return afterState;
  });
}

export async function addTaskUpdate(
  ctx: AuthContext,
  taskId: string,
  input: CreateTaskUpdateInput,
) {
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.dailyTask.findUnique({
      where: { id: taskId },
      select: { id: true, stationId: true, assigneeId: true },
    });

    if (!existing) {
      throw new NotFoundError("Task not found.");
    }

    assertCanMutateTask(ctx, existing);

    const createdUpdate = await tx.taskUpdate.create({
      data: {
        taskId,
        comment: input.comment?.trim() ? input.comment.trim() : null,
        photoUrl: input.photoUrl?.trim() ? input.photoUrl.trim() : null,
        updatedById: ctx.userId,
      },
      include: {
        updatedBy: { select: { id: true, fullName: true } },
      },
    });

    const result = serializeTaskUpdate(createdUpdate);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "TaskUpdate",
        entityId: createdUpdate.id,
        action: "CREATE",
        afterState: result,
      },
    });

    return result;
  });
}

