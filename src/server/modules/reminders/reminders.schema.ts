import { z } from "zod";

export const REMINDER_CATEGORIES = [
  "Tank refill",
  "Low fuel stock",
  "Fuel tanker arrival",
  "Licence renewal",
  "Insurance renewal",
  "Equipment maintenance",
  "Salary payment",
  "Customer credit collection",
  "Pending CA settlements",
  "Shift closing",
  "General",
] as const;

export type ReminderCategory = (typeof REMINDER_CATEGORIES)[number];

export const REMINDER_PRIORITIES = ["HIGH", "MEDIUM", "LOW"] as const;
export type ReminderPriorityValue = (typeof REMINDER_PRIORITIES)[number];

export const REMINDER_RECURRENCES = [
  "NONE",
  "DAILY",
  "WEEKLY",
  "MONTHLY",
  "YEARLY",
] as const;
export type ReminderRecurrenceValue = (typeof REMINDER_RECURRENCES)[number];

export const REMINDER_TABS = ["open", "today", "upcoming", "completed"] as const;
export type ReminderTab = (typeof REMINDER_TABS)[number];

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

const timeOnlySchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Time must be in HH:mm format.");

export const remindersOverviewQuerySchema = z.object({
  tab: z.enum(REMINDER_TABS).default("open"),
  date: dateOnlySchema.optional(),
});

export const reminderIdParamSchema = z.object({
  id: z.string().trim().min(1, "Reminder id is required.").max(64),
});

export const createReminderSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(160),
  description: z.string().trim().max(500).optional().nullable(),
  category: z.enum(REMINDER_CATEGORIES),
  date: dateOnlySchema,
  time: timeOnlySchema.optional().nullable(),
  priority: z.enum(REMINDER_PRIORITIES).default("MEDIUM"),
  recurrence: z.enum(REMINDER_RECURRENCES).default("NONE"),
  assigneeId: z.string().trim().min(1).max(64).optional().nullable(),
  assignedTo: z.string().trim().max(120).optional().default("Owner"),
});

export const updateReminderStatusSchema = z
  .object({
    done: z.boolean().optional(),
    completed: z.boolean().optional(),
    isCompleted: z.boolean().optional(),
    status: z.enum(["OPEN", "COMPLETED"]).optional(),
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

export type RemindersOverviewQueryInput = z.infer<
  typeof remindersOverviewQuerySchema
>;
export type CreateReminderInput = z.infer<typeof createReminderSchema>;
export type UpdateReminderStatusInput = z.infer<
  typeof updateReminderStatusSchema
>;

