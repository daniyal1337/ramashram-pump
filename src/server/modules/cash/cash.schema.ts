import { z } from "zod";

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

export const cashDenominationsSchema = z
  .object({
    "500": z.coerce.number().int().min(0).default(0),
    "200": z.coerce.number().int().min(0).default(0),
    "100": z.coerce.number().int().min(0).default(0),
    "50": z.coerce.number().int().min(0).default(0),
    "20": z.coerce.number().int().min(0).default(0),
    "10": z.coerce.number().int().min(0).default(0),
    "5c": z.coerce.number().int().min(0).default(0),
    "2c": z.coerce.number().int().min(0).default(0),
    "1c": z.coerce.number().int().min(0).default(0),
  })
  .strict();

export type CashDenominationBreakdown = z.infer<typeof cashDenominationsSchema>;

export const cashOverviewQuerySchema = z.object({
  businessDate: dateOnlySchema,
});

export type CashOverviewQueryInput = z.infer<typeof cashOverviewQuerySchema>;

export const drawerEntryActionTypeSchema = z.enum([
  "OPENING",
  "CASH_ADDED",
  "WITHDRAWN",
  "BANK_DEPOSIT",
  "CASH_EXPENSE",
  "TRANSFER_OUT",
  "TRANSFER_IN",
]);

export type DrawerEntryActionType = z.infer<typeof drawerEntryActionTypeSchema>;

export const createDrawerEntrySchema = z
  .object({
    businessDate: dateOnlySchema,
    entryType: drawerEntryActionTypeSchema,
    denominations: cashDenominationsSchema.optional(),
    amount: z.coerce.number().positive().finite().optional(),
    note: z.string().trim().max(500).optional(),
    shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
  })
  .refine(
    (data) => data.denominations !== undefined || data.amount !== undefined,
    {
      message: "Either denominations or amount must be provided.",
      path: ["amount"],
    },
  );

export type CreateDrawerEntryInput = z.infer<typeof createDrawerEntrySchema>;

export const reverseDrawerEntrySchema = z.object({
  reason: z.string().trim().min(3, "Reason must be at least 3 characters.").max(500),
});

export type ReverseDrawerEntryInput = z.infer<typeof reverseDrawerEntrySchema>;

export const reconcileDrawerSchema = z
  .object({
    businessDate: dateOnlySchema,
    denominations: cashDenominationsSchema.optional(),
    physicalCash: z.coerce.number().min(0).finite().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => data.denominations !== undefined || data.physicalCash !== undefined,
    {
      message: "Either denominations or physicalCash must be provided.",
      path: ["physicalCash"],
    },
  );

export type ReconcileDrawerInput = z.infer<typeof reconcileDrawerSchema>;

export const depositTypeSchema = z.enum(["CASH", "CASH_COINS", "BANK_TRANSFER"]);

export const createCaDepositSchema = z
  .object({
    caId: z.string().trim().min(1, "caId is required.").max(64),
    shiftNumber: z.coerce.number().int().min(1).max(3),
    businessDate: dateOnlySchema,
    depositType: depositTypeSchema,
    denominations: cashDenominationsSchema.optional(),
    amount: z.coerce.number().positive().finite().optional(),
    remarks: z.string().trim().max(500).optional(),
    receiptUrl: z.string().trim().url().max(512).optional(),
    confirmImmediately: z.boolean().optional(),
  })
  .refine(
    (data) => data.denominations !== undefined || data.amount !== undefined,
    {
      message: "Either denominations or amount must be provided.",
      path: ["amount"],
    },
  );

export type CreateCaDepositInput = z.infer<typeof createCaDepositSchema>;

export const rejectDepositSchema = z.object({
  reason: z.string().trim().min(3, "Reject reason must be at least 3 characters.").max(500),
});

export type RejectDepositInput = z.infer<typeof rejectDepositSchema>;

