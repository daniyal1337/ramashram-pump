import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createTaskSchema,
  createTaskUpdateSchema,
  tasksOverviewQuerySchema,
  updateTaskStatusSchema,
} from "./tasks.schema";
import {
  buildTasksOverviewData,
  serializeTask,
  type AssigneeOptionRowLike,
  type TaskRowLike,
} from "./tasks.service";

function makeTask(overrides: Partial<TaskRowLike> = {}): TaskRowLike {
  return {
    id: "task-1",
    stationId: "station-1",
    assigneeId: "emp-1",
    businessDate: new Date("2026-12-29T00:00:00.000Z"),
    title: "Check Nozzle Seals",
    dueTime: "09:00",
    done: false,
    doneAt: null,
    createdAt: new Date("2026-12-29T06:00:00.000Z"),
    assignee: {
      id: "emp-1",
      name: "Rajesh Kumar",
      empCode: "RSS-CA-101",
      role: "CA",
    },
    updates: [],
    ...overrides,
  };
}

describe("tasks.schema", () => {
  it("parses overview query with optional date", () => {
    expect(tasksOverviewQuerySchema.parse({})).toEqual({});
    expect(
      tasksOverviewQuerySchema.parse({ date: "2026-12-29" }),
    ).toEqual({ date: "2026-12-29" });
    expect(() =>
      tasksOverviewQuerySchema.parse({ date: "29-12-2026" }),
    ).toThrow();
  });

  it("validates createTaskSchema", () => {
    const parsed = createTaskSchema.parse({
      title: "Clean forecourt island",
      assigneeId: "emp-1",
      dueTime: "10:30",
      date: "2026-12-29",
    });
    expect(parsed.title).toBe("Clean forecourt island");
    expect(parsed.dueTime).toBe("10:30");

    expect(() =>
      createTaskSchema.parse({ title: "", dueTime: "10:30" }),
    ).toThrow();
  });

  it("validates updateTaskStatusSchema requires at least one status field", () => {
    expect(updateTaskStatusSchema.parse({ done: true })).toEqual({
      done: true,
    });
    expect(updateTaskStatusSchema.parse({ status: "COMPLETED" })).toEqual({
      status: "COMPLETED",
    });
    expect(() => updateTaskStatusSchema.parse({})).toThrow();
  });

  it("validates createTaskUpdateSchema requires comment or photoUrl", () => {
    expect(
      createTaskUpdateSchema.parse({ comment: "Cleaned and verified" }),
    ).toEqual({ comment: "Cleaned and verified" });
    expect(
      createTaskUpdateSchema.parse({
        photoUrl: "https://example.com/photo.jpg",
      }),
    ).toEqual({ photoUrl: "https://example.com/photo.jpg" });
    expect(() => createTaskUpdateSchema.parse({})).toThrow();
    expect(() =>
      createTaskUpdateSchema.parse({ photoUrl: "javascript:alert(1)" }),
    ).toThrow();
  });
});

describe("tasks.service", () => {
  it("serializes task with latest comment and photo URLs", () => {
    const row = makeTask({
      done: true,
      doneAt: new Date("2026-12-29T09:15:00.000Z"),
      updates: [
        {
          id: "upd-1",
          taskId: "task-1",
          comment: "Started check",
          photoUrl: "/uploads/photo-1.jpg",
          updatedById: "user-1",
          createdAt: new Date("2026-12-29T09:05:00.000Z"),
          updatedBy: { id: "user-1", fullName: "Rajesh Kumar" },
        },
        {
          id: "upd-2",
          taskId: "task-1",
          comment: "All seals intact",
          photoUrl: null,
          updatedById: "user-1",
          createdAt: new Date("2026-12-29T09:10:00.000Z"),
          updatedBy: { id: "user-1", fullName: "Rajesh Kumar" },
        },
      ],
    });

    const result = serializeTask(row);
    expect(result.status).toBe("COMPLETED");
    expect(result.isCompleted).toBe(true);
    expect(result.completedAt).toBe("2026-12-29T09:15:00.000Z");
    expect(result.comment).toBe("All seals intact");
    expect(result.photoUrls).toEqual(["/uploads/photo-1.jpg"]);
    expect(result.photoCount).toBe(1);
    expect(result.updates).toHaveLength(2);
  });

  it("builds overview KPIs and orders tasks by dueTime", () => {
    const assignees: AssigneeOptionRowLike[] = [
      {
        id: "emp-1",
        name: "Rajesh Kumar",
        empCode: "RSS-CA-101",
        role: "CA",
        designation: "Customer Attendant",
      },
    ];

    const rows = [
      makeTask({ id: "t-late", dueTime: "16:00", done: false }),
      makeTask({
        id: "t-early",
        dueTime: "08:00",
        done: true,
        doneAt: new Date("2026-12-29T08:10:00.000Z"),
        updates: [
          {
            id: "u-1",
            taskId: "t-early",
            comment: "Done",
            photoUrl: "/uploads/p1.jpg",
            updatedById: "user-1",
            createdAt: new Date("2026-12-29T08:10:00.000Z"),
            updatedBy: { id: "user-1", fullName: "Rajesh Kumar" },
          },
        ],
      }),
    ];

    const overview = buildTasksOverviewData(rows, assignees, "2026-12-29");
    expect(overview.summary).toEqual({
      completedCount: 1,
      totalCount: 2,
      completionPercent: 50,
      pendingCount: 1,
      updatesAndPhotosCount: 1,
    });
    expect(overview.tasks.map((t) => t.id)).toEqual(["t-early", "t-late"]);
    expect(overview.assigneeOptions).toHaveLength(1);
  });
});

