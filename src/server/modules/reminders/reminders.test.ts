import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/server/modules/auth/rbac";
import {
  buildRemindersOverviewData,
  createReminder,
  updateReminderStatus,
  type ReminderRowLike,
} from "./reminders.service";

const { mockDb, mockTx } = vi.hoisted(() => {
  const tx = {
    employee: { findUnique: vi.fn() },
    reminder: {
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    auditLog: { create: vi.fn() },
  };
  const db = {
    reminder: { findMany: vi.fn() },
    $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
  };
  return { mockDb: db, mockTx: tx };
});

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({
  getDb: () => mockDb,
}));

const OWNER_CTX: AuthContext = {
  userId: "user-owner",
  stationId: "station-1",
  role: "OWNER",
  employeeId: null,
  email: "owner@ramashram.test",
  fullName: "Station Owner",
  sessionId: "sess-1",
};

const CA_CTX: AuthContext = {
  ...OWNER_CTX,
  userId: "user-ca",
  role: "CA",
  employeeId: "emp-ca-1",
};

function makeReminder(overrides: Partial<ReminderRowLike> = {}): ReminderRowLike {
  return {
    id: "rem-1",
    stationId: "station-1",
    assigneeId: null,
    title: "Renew explosive licence",
    description: "Submit form before deadline",
    category: "Licence renewal",
    dueDate: new Date("2026-12-29T00:00:00.000Z"),
    dueTime: "10:00",
    priority: "HIGH",
    recurrence: "YEARLY",
    done: false,
    createdAt: new Date("2026-12-01T08:00:00.000Z"),
    assignee: null,
    ...overrides,
  };
}

describe("reminders.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("buildRemindersOverviewData", () => {
    const sampleRows: ReminderRowLike[] = [
      makeReminder({
        id: "rem-overdue",
        dueDate: new Date("2026-12-27T00:00:00.000Z"),
        dueTime: "09:00",
        priority: "MEDIUM",
        done: false,
      }),
      makeReminder({
        id: "rem-today-high",
        dueDate: new Date("2026-12-29T00:00:00.000Z"),
        dueTime: "10:00",
        priority: "HIGH",
        done: false,
      }),
      makeReminder({
        id: "rem-today-low",
        dueDate: new Date("2026-12-29T00:00:00.000Z"),
        dueTime: "10:00",
        priority: "LOW",
        done: false,
      }),
      makeReminder({
        id: "rem-upcoming",
        dueDate: new Date("2026-12-31T00:00:00.000Z"),
        dueTime: "14:00",
        priority: "HIGH",
        done: false,
      }),
      makeReminder({
        id: "rem-done",
        dueDate: new Date("2026-12-20T00:00:00.000Z"),
        dueTime: "11:00",
        done: true,
      }),
    ];

    it("computes KPI counts and filters open tab in sorted order", () => {
      const result = buildRemindersOverviewData(sampleRows, "open", "2026-12-29");
      expect(result.summary).toEqual({
        openCount: 4,
        dueTodayCount: 3, // overdue + 2 due today
        completedCount: 1,
      });
      expect(result.reminders.map((r) => r.id)).toEqual([
        "rem-overdue",
        "rem-today-high",
        "rem-today-low",
        "rem-upcoming",
      ]);
      expect(result.reminders[0]?.isOverdue).toBe(true);
      expect(result.reminders[1]?.isOverdue).toBe(false);
    });

    it("filters today tab (due today including overdue)", () => {
      const result = buildRemindersOverviewData(sampleRows, "today", "2026-12-29");
      expect(result.reminders.map((r) => r.id)).toEqual([
        "rem-overdue",
        "rem-today-high",
        "rem-today-low",
      ]);
    });

    it("filters upcoming tab (strictly after today)", () => {
      const result = buildRemindersOverviewData(sampleRows, "upcoming", "2026-12-29");
      expect(result.reminders.map((r) => r.id)).toEqual(["rem-upcoming"]);
    });

    it("filters completed tab", () => {
      const result = buildRemindersOverviewData(sampleRows, "completed", "2026-12-29");
      expect(result.reminders.map((r) => r.id)).toEqual(["rem-done"]);
      expect(result.reminders[0]?.status).toBe("COMPLETED");
      expect(result.reminders[0]?.isCompleted).toBe(true);
    });
  });

  describe("createReminder", () => {
    it("rejects users without reminders:write permission", async () => {
      await expect(
        createReminder(CA_CTX, {
          title: "Tank refill check",
          category: "Tank refill",
          date: "2026-12-30",
          priority: "MEDIUM",
          recurrence: "NONE",
          assignedTo: "Owner",
        }),
      ).rejects.toThrow("lacks permission 'reminders:write'");
    });

    it("creates reminder and writes AuditLog with afterState inside transaction", async () => {
      const createdRow = makeReminder({
        id: "rem-new",
        title: "Tank refill",
        category: "Tank refill",
        dueDate: new Date("2026-12-30T00:00:00.000Z"),
        dueTime: "08:30",
      });
      mockTx.reminder.create.mockResolvedValue(createdRow);
      mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

      const result = await createReminder(OWNER_CTX, {
        title: "Tank refill",
        category: "Tank refill",
        date: "2026-12-30",
        time: "08:30",
        priority: "HIGH",
        recurrence: "YEARLY",
        assignedTo: "Owner",
      });

      expect(result.id).toBe("rem-new");
      expect(result.assignedTo).toBe("Owner");
      expect(result.status).toBe("OPEN");
      expect(mockTx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stationId: "station-1",
            actorId: "user-owner",
            entityType: "Reminder",
            entityId: "rem-new",
            action: "CREATE",
            afterState: expect.objectContaining({ id: "rem-new" }),
          }),
        }),
      );
    });
  });

  describe("updateReminderStatus", () => {
    it("blocks cross-station status updates", async () => {
      mockTx.reminder.findUnique.mockResolvedValue(
        makeReminder({ stationId: "station-other" }),
      );

      await expect(
        updateReminderStatus(OWNER_CTX, "rem-1", { completed: true }),
      ).rejects.toThrow("Cross-station access is denied.");
    });

    it("toggles reminder status and logs beforeState and afterState", async () => {
      const existing = makeReminder({ done: false });
      const updated = makeReminder({ done: true });
      mockTx.reminder.findUnique.mockResolvedValue(existing);
      mockTx.reminder.update.mockResolvedValue(updated);
      mockTx.auditLog.create.mockResolvedValue({ id: "audit-2" });

      const result = await updateReminderStatus(OWNER_CTX, "rem-1", {
        completed: true,
      });

      expect(result.isCompleted).toBe(true);
      expect(result.status).toBe("COMPLETED");
      expect(mockTx.reminder.update).toHaveBeenCalledWith({
        where: { id: "rem-1" },
        data: { done: true },
        include: { assignee: { select: { name: true } } },
      });
      expect(mockTx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            entityType: "Reminder",
            entityId: "rem-1",
            action: "UPDATE_STATUS",
            beforeState: expect.objectContaining({ isCompleted: false }),
            afterState: expect.objectContaining({ isCompleted: true }),
          }),
        }),
      );
    });
  });
});

