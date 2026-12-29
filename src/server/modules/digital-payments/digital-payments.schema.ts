import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format.");

const monthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM month format.");

const timeHmSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Expected HH:mm time format.");

export const digitalPaymentChannelSchema = z.enum([
  "PAYTM",
  "XTRA_POWER",
  "ICICI_PINELABS",
  "MISC",
]);

export type DigitalPaymentChannelInput = z.infer<
  typeof digitalPaymentChannelSchema
>;

export const digitalPaymentsViewModeSchema = z.enum([
  "daily",
  "weekly",
  "monthly",
]);

export type DigitalPaymentsViewMode = z.infer<
  typeof digitalPaymentsViewModeSchema
>;

export const digitalPaymentsQuerySchema = z.object({
  mode: digitalPaymentsViewModeSchema.default("monthly"),
  date: dateOnlySchema.optional(),
  month: monthSchema.optional(),
  channel: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() !== "" ? v.trim().toUpperCase() : undefined))
    .pipe(digitalPaymentChannelSchema.optional()),
});

export type DigitalPaymentsQueryInput = z.infer<
  typeof digitalPaymentsQuerySchema
>;

export const createDigitalPaymentSchema = z.object({
  channel: digitalPaymentChannelSchema,
  amount: z.coerce.number().finite().positive("Amount must be greater than 0."),
  shiftNumber: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.null()])
    .optional()
    .default(null),
  date: dateOnlySchema,
  time: timeHmSchema.optional(),
  caId: z.string().min(1).max(64).nullable().optional(),
  referenceNo: z.string().trim().max(100).nullable().optional(),
  note: z.string().trim().max(500).nullable().optional(),
});

export type CreateDigitalPaymentInput = z.infer<
  typeof createDigitalPaymentSchema
>;

export const digitalPaymentIdParamSchema = z.object({
  id: z.string().min(1).max(64),
});

