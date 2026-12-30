import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

const timeOnlySchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Time must be in HH:mm format.");

export const tasksOverviewQuerySchema = z.object({
  date: dateOnlySchema.optional(),
});

export const taskIdParamSchema = z.object({
  id: z.string().trim().min(1, "Task id is required.").max(64),
});

export const createTaskSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(200),
  assigneeId: z.string().trim().min(1).max(64).optional().nullable(),
  assignedTo: z.string().trim().min(1).max(120).optional().nullable(),
  dueTime: timeOnlySchema.optional().nullable(),
  date: dateOnlySchema.optional(),
});

export const updateTaskStatusSchema = z
  .object({
    done: z.boolean().optional(),
    completed: z.boolean().optional(),
    isCompleted: z.boolean().optional(),
    status: z.enum(["PENDING", "COMPLETED"]).optional(),
  })
  .refine(
    (data) =>
      data.done !== undefined ||
      data.completed !== undefined ||
      data.isCompleted !== undefined ||
      data.status !== undefined,
    {
      message: "Provide done, completed, isCompleted, or status.",
    },
  );

export const createTaskUpdateSchema = z
  .object({
    comment: z.string().trim().max(500).optional().nullable(),
    photoUrl: z
      .string()
      .trim()
      .max(512)
      .refine(
        (val) =>
          val.startsWith("https://") ||
          val.startsWith("http://") ||
          val.startsWith("/"),
        { message: "Photo URL must be a valid relative or http(s) URL." },
      )
      .optional()
      .nullable(),
  })
  .refine(
    (data) =>
      (data.comment !== undefined &&
        data.comment !== null &&
        data.comment.trim().length > 0) ||
      (data.photoUrl !== undefined &&
        data.photoUrl !== null &&
        data.photoUrl.trim().length > 0),
    {
      message: "Provide a comment or a photoUrl.",
    },
  );

export type TasksOverviewQueryInput = z.infer<typeof tasksOverviewQuerySchema>;
export type CreateTaskInput = z.infer<typeof createTaskSchema>;
export type UpdateTaskStatusInput = z.infer<typeof updateTaskStatusSchema>;
export type CreateTaskUpdateInput = z.infer<typeof createTaskUpdateSchema>;

