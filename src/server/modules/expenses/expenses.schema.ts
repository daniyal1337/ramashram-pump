import { z } from "zod";

export const EXPENSE_CATEGORIES = [
  "Electricity",
  "Employee expenses",
  "Maintenance",
  "Cleaning",
  "Repairs",
  "Office expenses",
  "Transportation",
  "Other expenses",
] as const;

export const EXPENSE_METHODS = ["CASH", "UPI", "BANK", "CARD"] as const;

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format.");

export const expenseCategorySchema = z.enum(EXPENSE_CATEGORIES);
export type ExpenseCategory = z.infer<typeof expenseCategorySchema>;

export const expenseMethodSchema = z.enum(EXPENSE_METHODS);
export type ExpenseMethodInput = z.infer<typeof expenseMethodSchema>;

export const expensesOverviewQuerySchema = z.object({
  businessDate: dateOnlySchema.optional(),
  search: z.string().trim().max(200).optional().default(""),
  category: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined))
    .pipe(expenseCategorySchema.optional()),
  method: z
    .string()
    .optional()
    .transform((v) => (v && v.trim() !== "" ? v.trim().toUpperCase() : undefined))
    .pipe(expenseMethodSchema.optional()),
});

export type ExpensesOverviewQueryInput = z.infer<
  typeof expensesOverviewQuerySchema
>;

export const createExpenseSchema = z.object({
  category: expenseCategorySchema,
  description: z
    .string()
    .trim()
    .min(1, "Description is required.")
    .max(255, "Description must be at most 255 characters."),
  amount: z.coerce.number().finite().positive("Amount must be greater than 0."),
  method: expenseMethodSchema,
  paidBy: z.string().trim().max(120).optional(),
  businessDate: dateOnlySchema.optional(),
  note: z.string().trim().max(500).nullable().optional(),
  receiptUrl: z.string().trim().max(512).nullable().optional(),
});

export type CreateExpenseInput = z.infer<typeof createExpenseSchema>;

export const updateExpenseSchema = z
  .object({
    category: expenseCategorySchema.optional(),
    description: z
      .string()
      .trim()
      .min(1, "Description is required.")
      .max(255, "Description must be at most 255 characters.")
      .optional(),
    amount: z.coerce
      .number()
      .finite()
      .positive("Amount must be greater than 0.")
      .optional(),
    method: expenseMethodSchema.optional(),
    paidBy: z.string().trim().max(120).nullable().optional(),
    businessDate: dateOnlySchema.optional(),
    note: z.string().trim().max(500).nullable().optional(),
    receiptUrl: z.string().trim().max(512).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field must be provided to update.",
  });

export type UpdateExpenseInput = z.infer<typeof updateExpenseSchema>;

export const expenseIdParamSchema = z.object({
  id: z.string().min(1).max(64),
});

