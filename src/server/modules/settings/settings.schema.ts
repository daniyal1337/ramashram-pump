import { z } from "zod";

const TIME_HH_MM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export const updateBusinessInfoSchema = z.object({
  name: z.string().trim().min(1, "Station name is required").max(160),
  address: z.string().trim().max(255).nullable().optional(),
  phone: z.string().trim().max(32).nullable().optional(),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === "" || z.string().email().safeParse(v).success, {
      message: "Invalid email address",
    })
    .nullable()
    .optional(),
  gstin: z.string().trim().max(32).nullable().optional(),
  dealerCode: z.string().trim().max(64).nullable().optional(),
  oilCompany: z.string().trim().max(100).nullable().optional(),
});

export const updateFuelPricesSchema = z.object({
  MS: z.number().finite().positive("MS price must be greater than 0"),
  XP95: z.number().finite().positive("XP95 price must be greater than 0"),
  HSD: z.number().finite().positive("HSD price must be greater than 0"),
  CNG: z.number().finite().positive("CNG price must be greater than 0").optional(),
});

export const shiftTimingItemSchema = z.object({
  shiftNumber: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  name: z.string().trim().min(1).max(64).optional(),
  startTime: z.string().regex(TIME_HH_MM_REGEX, "startTime must be HH:mm"),
  endTime: z.string().regex(TIME_HH_MM_REGEX, "endTime must be HH:mm"),
});

export const updateShiftTimingsSchema = z
  .object({
    shifts: z.array(shiftTimingItemSchema).length(3, "Exactly 3 shifts are required"),
  })
  .superRefine((data, ctx) => {
    const numbers = new Set(data.shifts.map((s) => s.shiftNumber));
    if (numbers.size !== 3 || !numbers.has(1) || !numbers.has(2) || !numbers.has(3)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["shifts"],
        message: "Shifts must include shiftNumber 1, 2, and 3 exactly once",
      });
    }
  });

export type UpdateBusinessInfoInput = z.infer<typeof updateBusinessInfoSchema>;
export type UpdateFuelPricesInput = z.infer<typeof updateFuelPricesSchema>;
export type ShiftTimingItemInput = z.infer<typeof shiftTimingItemSchema>;
export type UpdateShiftTimingsInput = z.infer<typeof updateShiftTimingsSchema>;

