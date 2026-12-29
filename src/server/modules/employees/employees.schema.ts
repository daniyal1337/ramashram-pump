import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format.");

const monthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}$/, "Expected YYYY-MM month format.");

export const employeeIdParamSchema = z.object({
  id: z.string().min(1).max(64),
});

export const employeeDocParamSchema = z.object({
  id: z.string().min(1).max(64),
  docId: z.string().min(1).max(64),
});

export const caOverviewQuerySchema = z.object({
  shiftNumber: z.coerce
    .number()
    .int()
    .min(1)
    .max(3)
    .optional(),
  businessDate: dateOnlySchema.optional(),
  search: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export type CaOverviewQueryInput = z.infer<typeof caOverviewQuerySchema>;

export const caProfileQuerySchema = z.object({
  businessDate: dateOnlySchema.optional(),
  month: monthSchema.optional(),
});

export type CaProfileQueryInput = z.infer<typeof caProfileQuerySchema>;

export const employeeStatusSchema = z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]);

export const updateEmployeeStatusSchema = z
  .object({
    onLeave: z.boolean().optional(),
    status: employeeStatusSchema.optional(),
    note: z.string().trim().max(255).optional(),
  })
  .refine((data) => data.onLeave !== undefined || data.status !== undefined, {
    message: "Provide at least one of 'onLeave' or 'status'.",
  });

export type UpdateEmployeeStatusInput = z.infer<
  typeof updateEmployeeStatusSchema
>;

export const salaryPaymentMethodSchema = z.enum([
  "BANK_TRANSFER",
  "UPI",
  "CASH",
  "CHEQUE",
]);

export const createSalaryPaymentSchema = z.object({
  month: monthSchema,
  amount: z.coerce.number().finite().positive("Amount must be greater than 0."),
  method: salaryPaymentMethodSchema,
  referenceNo: z.string().trim().max(100).optional(),
  paidAt: z.string().datetime().optional(),
});

export type CreateSalaryPaymentInput = z.infer<
  typeof createSalaryPaymentSchema
>;

export const REQUIRED_DOCUMENT_TYPES = [
  "Photograph",
  "Aadhaar Card",
  "Address Proof",
  "Appointment Letter",
  "Police Verification",
] as const;

export const uploadEmployeeDocumentSchema = z.object({
  docType: z.enum(REQUIRED_DOCUMENT_TYPES),
  fileName: z.string().trim().min(1).max(255),
  fileType: z.string().trim().min(1).max(100).optional(),
  fileSize: z.coerce.number().int().positive().max(20 * 1024 * 1024).optional(),
  fileUrl: z.string().trim().url().max(512),
});

export type UploadEmployeeDocumentInput = z.infer<
  typeof uploadEmployeeDocumentSchema
>;

export const verifyEmployeeDocumentSchema = z.object({
  verified: z.boolean(),
});

export type VerifyEmployeeDocumentInput = z.infer<
  typeof verifyEmployeeDocumentSchema
>;

export const employeeUniformParamSchema = z.object({
  id: z.string().min(1).max(64),
  uniformId: z.string().min(1).max(64),
});

export const createEmployeeUniformSchema = z.object({
  itemName: z.string().trim().min(1).max(100),
  size: z.string().trim().max(32).optional(),
  quantity: z.coerce.number().int().positive().max(100).default(1),
  issuedAt: dateOnlySchema,
  condition: z.string().trim().max(64).optional(),
  note: z.string().trim().max(255).optional(),
});

export type CreateEmployeeUniformInput = z.infer<
  typeof createEmployeeUniformSchema
>;

export const updateEmployeeUniformSchema = z
  .object({
    size: z.string().trim().max(32).nullable().optional(),
    quantity: z.coerce.number().int().positive().max(100).optional(),
    returnedAt: dateOnlySchema.nullable().optional(),
    condition: z.string().trim().max(64).nullable().optional(),
    note: z.string().trim().max(255).nullable().optional(),
  })
  .refine(
    (data) =>
      data.size !== undefined ||
      data.quantity !== undefined ||
      data.returnedAt !== undefined ||
      data.condition !== undefined ||
      data.note !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateEmployeeUniformInput = z.infer<
  typeof updateEmployeeUniformSchema
>;

export const employeeRoleSchema = z.enum([
  "CA",
  "CASHIER",
  "MANAGER",
  "SUPERVISOR",
  "OTHER",
]);

export const employeeRoleFilterSchema = z.enum([
  "ALL",
  "CA",
  "CASHIER",
  "MANAGER",
  "SUPERVISOR",
  "OTHER",
]);

export const employeesOverviewQuerySchema = z.object({
  month: monthSchema.optional(),
  search: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
  role: employeeRoleFilterSchema.default("ALL"),
});

export type EmployeesOverviewQueryInput = z.infer<
  typeof employeesOverviewQuerySchema
>;

export const createEmployeeSchema = z.object({
  name: z.string().trim().min(1).max(120),
  role: employeeRoleSchema,
  monthlyGross: z.coerce
    .number()
    .finite()
    .positive("Monthly gross must be greater than 0."),
  designation: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(32).optional(),
  address: z.string().trim().max(255).optional(),
  joinedAt: dateOnlySchema.optional(),
  reference: z.string().trim().max(255).optional(),
  documentsPdfUrl: z.string().trim().url().max(512).optional(),
});

export type CreateEmployeeInput = z.infer<typeof createEmployeeSchema>;

export const shortagesQuerySchema = z.object({
  month: monthSchema.optional(),
  role: employeeRoleFilterSchema.default("CA"),
  search: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
});

export type ShortagesQueryInput = z.infer<typeof shortagesQuerySchema>;

export const createBalanceShortageSchema = z.object({
  employeeId: z.string().min(1).max(64),
  date: dateOnlySchema,
  amount: z.coerce
    .number()
    .finite()
    .refine((v) => v !== 0, "Amount must be non-zero."),
  note: z.string().trim().max(255).optional(),
});

export type CreateBalanceShortageInput = z.infer<
  typeof createBalanceShortageSchema
>;

