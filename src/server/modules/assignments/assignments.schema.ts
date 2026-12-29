import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD date format.");

const timeHmSchema = z
  .string()
  .regex(/^\d{2}:\d{2}$/, "Expected HH:MM time format.");

export const fuelTypeSchema = z.enum(["MS", "XP95", "HSD", "CNG"]);
export const nozzleSideSchema = z.enum(["FRONT", "BACK"]);
export const assignmentFilterStatusSchema = z.enum(["ASSIGNED", "UNASSIGNED"]);

export const assignmentsOverviewQuerySchema = z.object({
  shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
  businessDate: dateOnlySchema.optional(),
  pumpId: z.string().min(1).max(64).optional(),
  caId: z.string().min(1).max(64).optional(),
  fuelType: fuelTypeSchema.optional(),
  status: assignmentFilterStatusSchema.optional(),
});

export type AssignmentsOverviewQueryInput = z.infer<
  typeof assignmentsOverviewQuerySchema
>;

export const assignPairSchema = z
  .object({
    pumpId: z.string().min(1).max(64),
    side: nozzleSideSchema,
    caId: z.string().min(1).max(64),
    shiftNumber: z.coerce.number().int().min(1).max(3),
    businessDate: dateOnlySchema,
    startAt: z.string().datetime().optional(),
    endAt: z.string().datetime().optional(),
    startTime: timeHmSchema.optional(),
    endTime: timeHmSchema.optional(),
  })
  .refine(
    (data) =>
      (Boolean(data.startAt) && Boolean(data.endAt)) ||
      (Boolean(data.startTime) && Boolean(data.endTime)) ||
      (!data.startAt && !data.endAt && !data.startTime && !data.endTime),
    {
      message: "Provide both startAt/endAt or both startTime/endTime.",
    },
  );

export type AssignPairInput = z.infer<typeof assignPairSchema>;

export const handoverNozzleReadingSchema = z
  .object({
    nozzleId: z.string().min(1).max(64),
    openingMeter: z.number().finite().nonnegative(),
    closingMeter: z.number().finite().nonnegative(),
    testingQty: z.number().finite().nonnegative().default(0),
  })
  .refine((r) => r.closingMeter >= r.openingMeter, {
    message: "closingMeter must be greater than or equal to openingMeter.",
  });

export const createHandoverSchema = z.object({
  pumpId: z.string().min(1).max(64),
  side: nozzleSideSchema,
  shiftNumber: z.coerce.number().int().min(1).max(3),
  businessDate: dateOnlySchema,
  incomingCaId: z.string().min(1).max(64),
  handoverAt: z.string().datetime().optional(),
  readings: z.array(handoverNozzleReadingSchema).min(1),
  note: z.string().max(1000).optional(),
  photoUrl: z.string().max(512).optional(),
});

export type CreateHandoverInput = z.infer<typeof createHandoverSchema>;

export const cashDenominationBreakdownSchema = z.object({
  "500": z.number().int().nonnegative().optional(),
  "200": z.number().int().nonnegative().optional(),
  "100": z.number().int().nonnegative().optional(),
  "50": z.number().int().nonnegative().optional(),
  "20": z.number().int().nonnegative().optional(),
  "10": z.number().int().nonnegative().optional(),
  "5c": z.number().int().nonnegative().optional(),
  "2c": z.number().int().nonnegative().optional(),
  "1c": z.number().int().nonnegative().optional(),
});

export type CashDenominationBreakdown = z.infer<
  typeof cashDenominationBreakdownSchema
>;

export const createCashDropSchema = z
  .object({
    caId: z.string().min(1).max(64),
    shiftNumber: z.coerce.number().int().min(1).max(3),
    businessDate: dateOnlySchema,
    denominations: cashDenominationBreakdownSchema.optional(),
    amount: z.number().finite().positive().optional(),
    remarks: z.string().max(500).optional(),
    occurredAt: z.string().datetime().optional(),
  })
  .refine(
    (data) => data.denominations !== undefined || data.amount !== undefined,
    {
      message: "Provide either denominations breakdown or a direct amount.",
    },
  );

export type CreateCashDropInput = z.infer<typeof createCashDropSchema>;

export const cashDropsQuerySchema = z.object({
  caId: z.string().min(1).max(64).optional(),
  shiftNumber: z.coerce.number().int().min(1).max(3).optional(),
  businessDate: dateOnlySchema.optional(),
  search: z.string().max(120).optional(),
});

export type CashDropsQueryInput = z.infer<typeof cashDropsQuerySchema>;

