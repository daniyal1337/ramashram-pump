import { z } from "zod";

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

export const forecourtQuerySchema = z.object({
  shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
  businessDate: dateStringSchema.optional(),
});

export type ForecourtQueryInput = z.infer<typeof forecourtQuerySchema>;

export const updatePumpStatusSchema = z.object({
  status: z.enum(["ACTIVE", "MAINTENANCE"]),
});

export type UpdatePumpStatusInput = z.infer<typeof updatePumpStatusSchema>;

export const remapNozzleTankSchema = z.object({
  tankId: z.string().min(1, "tankId cannot be empty.").max(64).nullable(),
});

export type RemapNozzleTankInput = z.infer<typeof remapNozzleTankSchema>;

