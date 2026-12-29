import { z } from "zod";

const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

export const dateOnlySchema = z
  .string()
  .regex(dateOnlyRegex, "Date must be in YYYY-MM-DD format")
  .refine((value) => {
    const d = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
  }, "Invalid calendar date");

export const dailySheetDateQuerySchema = z.object({
  date: dateOnlySchema.optional(),
});

export const dailySheetSyncBodySchema = z.object({
  date: dateOnlySchema,
});

export const lubeSaleInputSchema = z.object({
  productId: z.string().min(1).max(64).optional(),
  skuCode: z.string().min(1).max(64).optional(),
  name: z.string().min(1).max(120).optional(),
  opening: z.number().finite().min(0).nullable(),
  closing: z.number().finite().min(0).nullable(),
  rate: z.number().finite().min(0),
});

export const digitalPaymentsInputSchema = z.object({
  paytm: z.number().finite().min(0).default(0),
  paytmCard: z.number().finite().min(0).default(0),
  ags: z.number().finite().min(0).default(0),
  pinelabs: z.number().finite().min(0).default(0),
  xtraPower: z.number().finite().min(0).default(0),
  other: z.number().finite().min(0).default(0),
});

export const upsertDailySheetSchema = z.object({
  date: dateOnlySchema,
  autoLinkDigitalToCreditCard: z.boolean().default(true),
  puc: z.number().finite().min(0).default(0),
  lastBalance: z.number().finite().default(0),
  customersDepositTyre: z.number().finite().min(0).default(0),
  customersDepositTyreNote: z.string().max(255).nullable().optional(),
  nfrPrevBalance: z.number().finite().default(0),
  lubes: z.array(lubeSaleInputSchema).optional(),
  digitalPayments: digitalPaymentsInputSchema.optional(),
});

export type DailySheetDateQueryInput = z.infer<typeof dailySheetDateQuerySchema>;
export type DailySheetSyncBodyInput = z.infer<typeof dailySheetSyncBodySchema>;
export type LubeSaleInput = z.infer<typeof lubeSaleInputSchema>;
export type DigitalPaymentsInput = z.infer<typeof digitalPaymentsInputSchema>;
export type UpsertDailySheetInput = z.infer<typeof upsertDailySheetSchema>;

