import { z } from "zod";

export const analyticsRangeSchema = z.enum(["7d", "30d", "60d"]);
export type AnalyticsRange = z.infer<typeof analyticsRangeSchema>;

export const analyticsFuelFilterSchema = z.enum(["ALL", "MS", "XP95", "HSD"]);
export type AnalyticsFuelFilter = z.infer<typeof analyticsFuelFilterSchema>;

const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format");

export const analyticsOverviewQuerySchema = z.object({
  range: analyticsRangeSchema.default("30d"),
  fuel: analyticsFuelFilterSchema.default("ALL"),
  endDate: isoDateSchema.optional(),
});

export type AnalyticsOverviewQuery = z.infer<typeof analyticsOverviewQuerySchema>;

