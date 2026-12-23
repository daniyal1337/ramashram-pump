import { z } from "zod";

const dateStringSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.");

export const updateTankAlertSchema = z
  .object({
    name: z.string().trim().min(1, "Tank name cannot be empty.").max(64).optional(),
    capacityLitres: z
      .number()
      .finite()
      .positive("capacityLitres must be greater than 0.")
      .optional(),
    openingStockLitres: z
      .number()
      .finite()
      .min(0, "openingStockLitres cannot be negative.")
      .optional(),
    minAlertLitres: z
      .number()
      .finite()
      .min(1000, "Minimum alert threshold must be at least 1,000 L.")
      .max(38000, "Minimum alert threshold cannot exceed 38,000 L.")
      .optional(),
  })
  .refine(
    (data) =>
      data.name !== undefined ||
      data.capacityLitres !== undefined ||
      data.openingStockLitres !== undefined ||
      data.minAlertLitres !== undefined,
    { message: "Provide at least one field to update." },
  );

export type UpdateTankAlertInput = z.infer<typeof updateTankAlertSchema>;

export const createFuelDeliverySchema = z.object({
  tankId: z.string().min(1, "tankId is required.").max(64),
  supplierId: z.string().min(1, "supplierId is required.").max(64),
  deliveryDate: dateStringSchema,
  tankerNo: z.string().trim().min(1, "tankerNo is required.").max(64),
  invoiceNo: z.string().trim().min(1, "invoiceNo is required.").max(64),
  qtyLitres: z.number().finite().positive("qtyLitres must be greater than 0."),
  rate: z.number().finite().positive("rate must be greater than 0."),
  paidAmount: z.number().finite().min(0, "paidAmount cannot be negative.").default(0),
  invoicePhotoUrl: z.string().trim().url().max(512).optional(),
  forceOverfill: z.boolean().default(false),
  notes: z.string().trim().max(500).optional(),
});

export type CreateFuelDeliveryInput = z.infer<typeof createFuelDeliverySchema>;

export const createTankDipSchema = z.object({
  tankId: z.string().min(1, "tankId is required.").max(64),
  businessDate: dateStringSchema,
  physicalDipLitres: z
    .number()
    .finite()
    .min(0, "physicalDipLitres cannot be negative."),
});

export type CreateTankDipInput = z.infer<typeof createTankDipSchema>;

export const createFuelPriceSchema = z.object({
  fuelType: z.enum(["MS", "XP95", "HSD", "CNG"]),
  unit: z.enum(["L", "KG"]),
  ratePerUnit: z.number().finite().positive("ratePerUnit must be greater than 0."),
  effectiveFrom: z.union([
    z.string().datetime(),
    dateStringSchema,
  ]),
});

export type CreateFuelPriceInput = z.infer<typeof createFuelPriceSchema>;

