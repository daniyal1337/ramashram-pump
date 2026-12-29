import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const dailyStatementQuerySchema = z.object({
  date: dateOnlySchema.optional(),
});

export const closeDaySchema = z.object({
  date: dateOnlySchema,
});

export type DailyStatementQuery = z.infer<typeof dailyStatementQuerySchema>;
export type CloseDayInput = z.infer<typeof closeDaySchema>;

