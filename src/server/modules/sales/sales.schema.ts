import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "businessDate must be in YYYY-MM-DD format.");

export const shiftNumberSchema = z.coerce
  .number()
  .int()
  .min(1, "shiftNumber must be 1, 2, or 3.")
  .max(3, "shiftNumber must be 1, 2, or 3.");

export const salesOverviewQuerySchema = z.object({
  shiftNumber: shiftNumberSchema.optional().default(1),
  businessDate: dateOnlySchema.optional(),
});
export type SalesOverviewQueryInput = z.infer<typeof salesOverviewQuerySchema>;

export const saveClosingMeterSchema = z.object({
  shiftNumber: shiftNumberSchema,
  businessDate: dateOnlySchema,
  closingMeter: z.number().finite().min(0, "closingMeter must be non-negative."),
  openingMeter: z.number().finite().min(0).optional(),
  readingId: z.string().trim().min(1).optional(),
});
export type SaveClosingMeterInput = z.infer<typeof saveClosingMeterSchema>;

export const meterCorrectionSchema = z.object({
  field: z.enum(["OPENING", "CLOSING"]),
  newValue: z.number().finite().min(0, "newValue must be non-negative."),
  reason: z.string().trim().min(3, "reason is required (min 3 characters).").max(500),
});
export type MeterCorrectionInput = z.infer<typeof meterCorrectionSchema>;

export const addFuelTestingSchema = z.object({
  nozzleId: z.string().trim().min(1, "nozzleId is required."),
  shiftNumber: shiftNumberSchema,
  businessDate: dateOnlySchema,
  qty: z.number().finite().min(0.5, "qty must be at least 0.5 litres."),
  reason: z.string().trim().min(2, "reason is required.").max(255),
});
export type AddFuelTestingInput = z.infer<typeof addFuelTestingSchema>;

export const updateCaSettlementSchema = z
  .object({
    shiftNumber: shiftNumberSchema,
    businessDate: dateOnlySchema,
    upiAmount: z.number().finite().min(0, "upiAmount must be non-negative.").optional(),
    cardAmount: z.number().finite().min(0, "cardAmount must be non-negative.").optional(),
  })
  .refine(
    (data) => data.upiAmount !== undefined || data.cardAmount !== undefined,
    { message: "At least one of upiAmount or cardAmount must be provided." },
  );
export type UpdateCaSettlementInput = z.infer<typeof updateCaSettlementSchema>;

export const closeDaySchema = z.object({
  businessDate: dateOnlySchema,
  shiftNumber: shiftNumberSchema.optional(),
  note: z.string().trim().max(500).optional(),
});
export type CloseDayInput = z.infer<typeof closeDaySchema>;

