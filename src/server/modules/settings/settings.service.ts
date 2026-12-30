import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { NotFoundError } from "@/server/utils/errors";
import type {
  UpdateBusinessInfoInput,
  UpdateFuelPricesInput,
  UpdateShiftTimingsInput,
} from "./settings.schema";

type FuelTypeKey = "MS" | "XP95" | "HSD" | "CNG";
type FuelUnitKey = "L" | "KG";

const FUEL_TYPES: readonly FuelTypeKey[] = ["MS", "XP95", "HSD", "CNG"];

function fuelUnitFor(fuelType: FuelTypeKey): FuelUnitKey {
  return fuelType === "CNG" ? "KG" : "L";
}

function normalizeOptionalString(value: string | null): string | null {
  if (value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function toNumber(value: Prisma.Decimal | number | string): number {
  return Number(value);
}

function isOvernightShift(startTime: string, endTime: string): boolean {
  return endTime <= startTime;
}

export interface BusinessInfoDto {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  dealerCode: string | null;
  oilCompany: string | null;
}

export interface FuelPricesDto {
  MS: number | null;
  XP95: number | null;
  HSD: number | null;
  CNG?: number | null;
}

export interface ShiftTemplateDto {
  shiftNumber: number;
  name: string;
  startTime: string;
  endTime: string;
}

export interface SettingsDto {
  businessInfo: BusinessInfoDto;
  fuelPrices: FuelPricesDto;
  shifts: ShiftTemplateDto[];
}

function serializeBusinessInfo(station: {
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  gstin: string | null;
  dealerCode: string | null;
  oilCompany: string | null;
}): BusinessInfoDto {
  return {
    name: station.name,
    address: station.address,
    phone: station.phone,
    email: station.email,
    gstin: station.gstin,
    dealerCode: station.dealerCode,
    oilCompany: station.oilCompany,
  };
}

function buildLatestFuelPricesMap(
  rows: ReadonlyArray<{
    fuelType: FuelTypeKey;
    ratePerUnit: Prisma.Decimal | number | string;
    effectiveFrom: Date;
  }>,
): FuelPricesDto {
  const latestByFuel = new Map<FuelTypeKey, { rate: number; effectiveFrom: Date }>();

  for (const row of rows) {
    const existing = latestByFuel.get(row.fuelType);
    if (!existing || row.effectiveFrom > existing.effectiveFrom) {
      latestByFuel.set(row.fuelType, {
        rate: toNumber(row.ratePerUnit),
        effectiveFrom: row.effectiveFrom,
      });
    }
  }

  const result: FuelPricesDto = {
    MS: latestByFuel.get("MS")?.rate ?? null,
    XP95: latestByFuel.get("XP95")?.rate ?? null,
    HSD: latestByFuel.get("HSD")?.rate ?? null,
  };

  if (latestByFuel.has("CNG")) {
    result.CNG = latestByFuel.get("CNG")?.rate ?? null;
  }

  return result;
}

export async function getSettings(ctx: AuthContext): Promise<SettingsDto> {
  assertPermission(ctx, "settings:read");
  const db = getDb();

  const [station, fuelPriceRows, shiftRows] = await Promise.all([
    db.station.findUnique({
      where: { id: ctx.stationId },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        email: true,
        gstin: true,
        dealerCode: true,
        oilCompany: true,
      },
    }),
    db.fuelPrice.findMany({
      where: { stationId: ctx.stationId },
      orderBy: [{ fuelType: "asc" }, { effectiveFrom: "desc" }],
      select: {
        fuelType: true,
        ratePerUnit: true,
        effectiveFrom: true,
      },
    }),
    db.shiftDefinition.findMany({
      where: {
        stationId: ctx.stationId,
        shiftNumber: { in: [1, 2, 3] },
      },
      orderBy: { shiftNumber: "asc" },
      select: {
        shiftNumber: true,
        name: true,
        startTime: true,
        endTime: true,
      },
    }),
  ]);

  if (!station) {
    throw new NotFoundError("Station not found.");
  }
  assertSameStation(ctx, station.id);

  return {
    businessInfo: serializeBusinessInfo(station),
    fuelPrices: buildLatestFuelPricesMap(fuelPriceRows),
    shifts: shiftRows.map((s) => ({
      shiftNumber: s.shiftNumber,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
    })),
  };
}

export async function updateBusinessInfo(
  ctx: AuthContext,
  input: UpdateBusinessInfoInput,
): Promise<BusinessInfoDto> {
  assertPermission(ctx, "settings:write");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.station.findUnique({
      where: { id: ctx.stationId },
      select: {
        id: true,
        name: true,
        address: true,
        phone: true,
        email: true,
        gstin: true,
        dealerCode: true,
        oilCompany: true,
      },
    });

    if (!existing) {
      throw new NotFoundError("Station not found.");
    }
    assertSameStation(ctx, existing.id);

    const beforeState = serializeBusinessInfo(existing);

    const updated = await tx.station.update({
      where: { id: ctx.stationId },
      data: {
        name: input.name,
        ...(input.address !== undefined ? { address: normalizeOptionalString(input.address) } : {}),
        ...(input.phone !== undefined ? { phone: normalizeOptionalString(input.phone) } : {}),
        ...(input.email !== undefined ? { email: normalizeOptionalString(input.email) } : {}),
        ...(input.gstin !== undefined ? { gstin: normalizeOptionalString(input.gstin) } : {}),
        ...(input.dealerCode !== undefined
          ? { dealerCode: normalizeOptionalString(input.dealerCode) }
          : {}),
        ...(input.oilCompany !== undefined
          ? { oilCompany: normalizeOptionalString(input.oilCompany) }
          : {}),
      },
      select: {
        name: true,
        address: true,
        phone: true,
        email: true,
        gstin: true,
        dealerCode: true,
        oilCompany: true,
      },
    });

    const afterState = serializeBusinessInfo(updated);

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Station",
        entityId: ctx.stationId,
        action: "settings.business.updated",
        beforeState: beforeState as unknown as Prisma.InputJsonValue,
        afterState: afterState as unknown as Prisma.InputJsonValue,
      },
    });

    return afterState;
  });
}

export async function updateFuelPrices(
  ctx: AuthContext,
  input: UpdateFuelPricesInput,
): Promise<{ fuelPrices: FuelPricesDto; effectiveFrom: string }> {
  assertPermission(ctx, "settings:write");
  const db = getDb();
  const effectiveFrom = new Date();

  return db.$transaction(async (tx) => {
    const existingRows = await tx.fuelPrice.findMany({
      where: { stationId: ctx.stationId },
      orderBy: [{ fuelType: "asc" }, { effectiveFrom: "desc" }],
      select: {
        fuelType: true,
        ratePerUnit: true,
        effectiveFrom: true,
      },
    });

    const beforeState = buildLatestFuelPricesMap(existingRows);

    const fuelsToUpdate: FuelTypeKey[] = ["MS", "XP95", "HSD"];
    if (input.CNG !== undefined) {
      fuelsToUpdate.push("CNG");
    }

    for (const fuelType of fuelsToUpdate) {
      const rate = input[fuelType];
      if (rate === undefined) continue;
      await tx.fuelPrice.create({
        data: {
          stationId: ctx.stationId,
          fuelType,
          unit: fuelUnitFor(fuelType),
          ratePerUnit: new Prisma.Decimal(rate),
          effectiveFrom,
        },
      });
    }

    const afterState: FuelPricesDto = {
      ...beforeState,
      MS: input.MS,
      XP95: input.XP95,
      HSD: input.HSD,
      ...(input.CNG !== undefined ? { CNG: input.CNG } : {}),
    };

    // Ensure consistent key order
    const normalizedAfter: FuelPricesDto = {
      MS: afterState.MS,
      XP95: afterState.XP95,
      HSD: afterState.HSD,
      ...(afterState.CNG !== undefined ? { CNG: afterState.CNG } : {}),
    };

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "FuelPrice",
        entityId: ctx.stationId,
        action: "settings.fuel_prices.updated",
        beforeState: beforeState as unknown as Prisma.InputJsonValue,
        afterState: {
          ...normalizedAfter,
          effectiveFrom: effectiveFrom.toISOString(),
        } as unknown as Prisma.InputJsonValue,
      },
    });

    return {
      fuelPrices: normalizedAfter,
      effectiveFrom: effectiveFrom.toISOString(),
    };
  });
}

export async function updateShiftTimings(
  ctx: AuthContext,
  input: UpdateShiftTimingsInput,
): Promise<{ shifts: ShiftTemplateDto[] }> {
  assertPermission(ctx, "settings:write");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.shiftDefinition.findMany({
      where: {
        stationId: ctx.stationId,
        shiftNumber: { in: [1, 2, 3] },
      },
      orderBy: { shiftNumber: "asc" },
      select: {
        id: true,
        shiftNumber: true,
        code: true,
        name: true,
        startTime: true,
        endTime: true,
        isOvernight: true,
      },
    });

    const beforeState = existing.map((s) => ({
      shiftNumber: s.shiftNumber,
      name: s.name,
      startTime: s.startTime,
      endTime: s.endTime,
    }));

    const existingByNumber = new Map(existing.map((s) => [s.shiftNumber, s]));
    const updatedShifts: ShiftTemplateDto[] = [];

    const sortedInput = [...input.shifts].sort((a, b) => a.shiftNumber - b.shiftNumber);

    for (const shift of sortedInput) {
      const current = existingByNumber.get(shift.shiftNumber);
      const isOvernight = isOvernightShift(shift.startTime, shift.endTime);
      const name = shift.name ?? current?.name ?? `Shift ${shift.shiftNumber}`;

      if (current) {
        const updated = await tx.shiftDefinition.update({
          where: { id: current.id },
          data: {
            name,
            startTime: shift.startTime,
            endTime: shift.endTime,
            isOvernight,
          },
          select: {
            shiftNumber: true,
            name: true,
            startTime: true,
            endTime: true,
          },
        });
        updatedShifts.push(updated);
      } else {
        const created = await tx.shiftDefinition.create({
          data: {
            stationId: ctx.stationId,
            shiftNumber: shift.shiftNumber,
            code: `S${shift.shiftNumber}`,
            name,
            startTime: shift.startTime,
            endTime: shift.endTime,
            isOvernight,
          },
          select: {
            shiftNumber: true,
            name: true,
            startTime: true,
            endTime: true,
          },
        });
        updatedShifts.push(created);
      }
    }

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "ShiftDefinition",
        entityId: ctx.stationId,
        action: "settings.shifts.updated",
        beforeState: beforeState as unknown as Prisma.InputJsonValue,
        afterState: updatedShifts as unknown as Prisma.InputJsonValue,
      },
    });

    return { shifts: updatedShifts };
  });
}

export { FUEL_TYPES };

