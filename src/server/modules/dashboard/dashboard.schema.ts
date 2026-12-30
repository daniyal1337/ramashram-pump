import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

export const dashboardRangeSchema = z.enum(["today", "7d", "30d", "custom"]);
export type DashboardRange = z.infer<typeof dashboardRangeSchema>;

export const dashboardSeriesSchema = z.enum([
  "sales_trend",
  "fuel_split",
  "shift_wise",
  "ca_performance",
  "payment_split",
]);
export type DashboardSeries = z.infer<typeof dashboardSeriesSchema>;

export const dashboardOverviewQuerySchema = z
  .object({
    shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
    businessDate: dateOnlySchema.optional(),
    range: dashboardRangeSchema.default("7d"),
    series: dashboardSeriesSchema.default("sales_trend"),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
  })
  .superRefine((data, ctx) => {
    if (data.range === "custom") {
      if (!data.from || !data.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Both 'from' and 'to' are required when range is 'custom'.",
          path: ["from"],
        });
      } else if (data.from > data.to) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "'from' date must be on or before 'to' date.",
          path: ["from"],
        });
      }
    }
  });

export type DashboardOverviewQuery = z.infer<typeof dashboardOverviewQuerySchema>;

export const dashboardNotificationsQuerySchema = z.object({
  businessDate: dateOnlySchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
});

export type DashboardNotificationsQuery = z.infer<
  typeof dashboardNotificationsQuerySchema
>;

