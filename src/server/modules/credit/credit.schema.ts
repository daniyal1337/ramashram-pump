import { z } from "zod";

export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format.");

export const fuelTypeSchema = z.enum(["MS", "XP95", "HSD", "CNG"]);

export const creditStatusFilterSchema = z.enum([
  "ALL",
  "PENDING",
  "PAID",
  "OVERDUE",
  "LIMIT_EXCEEDED",
]);
export type CreditStatusFilter = z.infer<typeof creditStatusFilterSchema>;

export const creditPaymentMethodSchema = z.enum(["CASH", "UPI", "BANK"]);
export type CreditPaymentMethod = z.infer<typeof creditPaymentMethodSchema>;

export const statementPeriodSchema = z.enum(["7d", "30d", "month", "custom"]);
export type StatementPeriod = z.infer<typeof statementPeriodSchema>;

export const creditOverviewQuerySchema = z.object({
  businessDate: dateOnlySchema.optional(),
  search: z.string().max(120).optional(),
  status: creditStatusFilterSchema.default("ALL"),
});
export type CreditOverviewQueryInput = z.infer<typeof creditOverviewQuerySchema>;

function parseVehicleNumbers(val: unknown): string[] {
  if (val === undefined || val === null || val === "") return [];
  if (Array.isArray(val)) {
    return val
      .map((item) => String(item).trim().toUpperCase())
      .filter((s) => s.length > 0);
  }
  if (typeof val === "string") {
    return val
      .split(",")
      .map((item) => item.trim().toUpperCase())
      .filter((s) => s.length > 0);
  }
  return [];
}

export const createCreditCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required.").max(160),
  contact: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(32).optional(),
  vehicleNumbers: z
    .union([z.array(z.string().max(32)), z.string().max(500)])
    .optional()
    .transform((v) => parseVehicleNumbers(v)),
  openingBalance: z.coerce.number().finite().nonnegative().default(0),
  creditLimit: z.coerce.number().finite().nonnegative().default(50000),
  address: z.string().trim().max(255).optional(),
});
export type CreateCreditCustomerInput = z.infer<typeof createCreditCustomerSchema>;

export const createCreditSaleSchema = z.object({
  customerId: z.string().min(1).max(64),
  shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
  businessDate: dateOnlySchema,
  fuelType: fuelTypeSchema,
  qty: z.coerce.number().finite().positive("qty must be greater than 0."),
  rate: z.coerce.number().finite().positive("rate must be greater than 0."),
  vehicleNo: z.string().trim().max(32).optional(),
  pumpId: z.string().min(1).max(64).optional(),
  nozzleId: z.string().min(1).max(64).optional(),
  caId: z.string().min(1).max(64).optional(),
  note: z.string().trim().max(500).optional(),
});
export type CreateCreditSaleInput = z.infer<typeof createCreditSaleSchema>;

export const createCreditPaymentSchema = z.object({
  customerId: z.string().min(1).max(64),
  shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
  businessDate: dateOnlySchema,
  amount: z.coerce.number().finite().positive("amount must be greater than 0."),
  method: creditPaymentMethodSchema,
  referenceNo: z.string().trim().max(100).optional(),
  note: z.string().trim().max(500).optional(),
});
export type CreateCreditPaymentInput = z.infer<typeof createCreditPaymentSchema>;

export const reverseCreditTxSchema = z.object({
  reason: z.string().trim().min(3, "Reason is required (min 3 characters).").max(500),
});
export type ReverseCreditTxInput = z.infer<typeof reverseCreditTxSchema>;

export const statementQuerySchema = z
  .object({
    period: statementPeriodSchema.default("30d"),
    from: dateOnlySchema.optional(),
    to: dateOnlySchema.optional(),
  })
  .refine(
    (data) => {
      if (data.period === "custom") {
        return Boolean(data.from) && Boolean(data.to);
      }
      return true;
    },
    {
      message: "Custom period requires both 'from' and 'to' dates (YYYY-MM-DD).",
    },
  );
export type StatementQueryInput = z.infer<typeof statementQuerySchema>;

