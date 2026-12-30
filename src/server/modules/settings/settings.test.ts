import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthContext } from "@/server/modules/auth/rbac";
import { ForbiddenError } from "@/server/utils/errors";
import {
  getSettings,
  updateBusinessInfo,
  updateFuelPrices,
  updateShiftTimings,
} from "./settings.service";

const { mockDb, mockTx } = vi.hoisted(() => {
  const tx = {
    station: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    fuelPrice: {
      findMany: vi.fn(),
      create: vi.fn(),
    },
    shiftDefinition: {
      findMany: vi.fn(),
      update: vi.fn(),
      create: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };
  const db = {
    station: { findUnique: vi.fn() },
    fuelPrice: { findMany: vi.fn() },
    shiftDefinition: { findMany: vi.fn() },
    $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
  };
  return { mockDb: db, mockTx: tx };
});

vi.mock("server-only", () => ({}));
vi.mock("@/server/db", () => ({
  getDb: () => mockDb,
}));

const OWNER_CTX: AuthContext = {
  userId: "user-owner",
  stationId: "station-1",
  role: "OWNER",
  employeeId: null,
  email: "owner@ramashram.test",
  fullName: "Station Owner",
  sessionId: "sess-1",
};

const MANAGER_CTX: AuthContext = {
  ...OWNER_CTX,
  userId: "user-manager",
  role: "MANAGER",
};

const SAMPLE_STATION = {
  id: "station-1",
  name: "Ramashram Service Station",
  address: "NH-2, Varanasi",
  phone: "9876543210",
  email: "contact@ramashram.test",
  gstin: "09ABCDE1234F1Z5",
  dealerCode: "IOCL-12345",
  oilCompany: "IndianOil",
};

describe("settings.service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe("getSettings", () => {
    it("denies roles without settings:read", async () => {
      await expect(getSettings(MANAGER_CTX)).rejects.toThrow(ForbiddenError);
    });

    it("returns business info, latest fuel prices, and shifts scoped to stationId", async () => {
      mockDb.station.findUnique.mockResolvedValue(SAMPLE_STATION);
      mockDb.fuelPrice.findMany.mockResolvedValue([
        {
          fuelType: "MS",
          ratePerUnit: "96.50",
          effectiveFrom: new Date("2026-12-20T00:00:00.000Z"),
        },
        {
          fuelType: "MS",
          ratePerUnit: "95.00",
          effectiveFrom: new Date("2026-12-01T00:00:00.000Z"),
        },
        {
          fuelType: "XP95",
          ratePerUnit: "103.25",
          effectiveFrom: new Date("2026-12-20T00:00:00.000Z"),
        },
        {
          fuelType: "HSD",
          ratePerUnit: "89.80",
          effectiveFrom: new Date("2026-12-20T00:00:00.000Z"),
        },
      ]);
      mockDb.shiftDefinition.findMany.mockResolvedValue([
        { shiftNumber: 1, name: "Morning", startTime: "06:00", endTime: "14:00" },
        { shiftNumber: 2, name: "Afternoon", startTime: "14:00", endTime: "22:00" },
        { shiftNumber: 3, name: "Night", startTime: "22:00", endTime: "06:00" },
      ]);

      const result = await getSettings(OWNER_CTX);

      expect(mockDb.station.findUnique).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "station-1" } }),
      );
      expect(result.businessInfo).toEqual({
        name: SAMPLE_STATION.name,
        address: SAMPLE_STATION.address,
        phone: SAMPLE_STATION.phone,
        email: SAMPLE_STATION.email,
        gstin: SAMPLE_STATION.gstin,
        dealerCode: SAMPLE_STATION.dealerCode,
        oilCompany: SAMPLE_STATION.oilCompany,
      });
      expect(result.fuelPrices).toEqual({
        MS: 96.5,
        XP95: 103.25,
        HSD: 89.8,
      });
      expect(result.shifts).toHaveLength(3);
    });
  });

  describe("updateBusinessInfo", () => {
    it("denies roles without settings:write", async () => {
      await expect(
        updateBusinessInfo(MANAGER_CTX, { name: "Updated" }),
      ).rejects.toThrow(ForbiddenError);
    });

    it("updates station info and writes AuditLog with before/after state", async () => {
      mockTx.station.findUnique.mockResolvedValue(SAMPLE_STATION);
      mockTx.station.update.mockResolvedValue({
        ...SAMPLE_STATION,
        name: "Ramashram Fuels",
        phone: "9999999999",
      });
      mockTx.auditLog.create.mockResolvedValue({ id: "audit-1" });

      const result = await updateBusinessInfo(OWNER_CTX, {
        name: "Ramashram Fuels",
        phone: "9999999999",
      });

      expect(result.name).toBe("Ramashram Fuels");
      expect(result.phone).toBe("9999999999");
      expect(mockTx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stationId: "station-1",
            actorId: "user-owner",
            entityType: "Station",
            entityId: "station-1",
            action: "settings.business.updated",
            beforeState: expect.objectContaining({ name: "Ramashram Service Station" }),
            afterState: expect.objectContaining({ name: "Ramashram Fuels" }),
          }),
        }),
      );
    });
  });

  describe("updateFuelPrices", () => {
    it("inserts new FuelPrice rows with effectiveFrom and writes AuditLog", async () => {
      mockTx.fuelPrice.findMany.mockResolvedValue([
        {
          fuelType: "MS",
          ratePerUnit: "95.00",
          effectiveFrom: new Date("2026-12-01T00:00:00.000Z"),
        },
      ]);
      mockTx.fuelPrice.create.mockResolvedValue({ id: "fp-1" });
      mockTx.auditLog.create.mockResolvedValue({ id: "audit-2" });

      const result = await updateFuelPrices(OWNER_CTX, {
        MS: 97.5,
        XP95: 104.0,
        HSD: 90.2,
        CNG: 86.5,
      });

      expect(mockTx.fuelPrice.create).toHaveBeenCalledTimes(4);
      expect(result.fuelPrices).toEqual({
        MS: 97.5,
        XP95: 104.0,
        HSD: 90.2,
        CNG: 86.5,
      });
      expect(mockTx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stationId: "station-1",
            actorId: "user-owner",
            entityType: "FuelPrice",
            action: "settings.fuel_prices.updated",
          }),
        }),
      );
    });
  });

  describe("updateShiftTimings", () => {
    it("updates shift definitions and writes AuditLog", async () => {
      mockTx.shiftDefinition.findMany.mockResolvedValue([
        {
          id: "sd-1",
          shiftNumber: 1,
          code: "S1",
          name: "Morning",
          startTime: "06:00",
          endTime: "14:00",
          isOvernight: false,
        },
        {
          id: "sd-2",
          shiftNumber: 2,
          code: "S2",
          name: "Afternoon",
          startTime: "14:00",
          endTime: "22:00",
          isOvernight: false,
        },
        {
          id: "sd-3",
          shiftNumber: 3,
          code: "S3",
          name: "Night",
          startTime: "22:00",
          endTime: "06:00",
          isOvernight: true,
        },
      ]);
      mockTx.shiftDefinition.update
        .mockResolvedValueOnce({
          shiftNumber: 1,
          name: "Morning",
          startTime: "07:00",
          endTime: "15:00",
        })
        .mockResolvedValueOnce({
          shiftNumber: 2,
          name: "Afternoon",
          startTime: "15:00",
          endTime: "23:00",
        })
        .mockResolvedValueOnce({
          shiftNumber: 3,
          name: "Night",
          startTime: "23:00",
          endTime: "07:00",
        });
      mockTx.auditLog.create.mockResolvedValue({ id: "audit-3" });

      const result = await updateShiftTimings(OWNER_CTX, {
        shifts: [
          { shiftNumber: 1, startTime: "07:00", endTime: "15:00" },
          { shiftNumber: 2, startTime: "15:00", endTime: "23:00" },
          { shiftNumber: 3, startTime: "23:00", endTime: "07:00" },
        ],
      });

      expect(result.shifts).toHaveLength(3);
      expect(mockTx.shiftDefinition.update).toHaveBeenCalledTimes(3);
      expect(mockTx.auditLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            stationId: "station-1",
            actorId: "user-owner",
            entityType: "ShiftDefinition",
            action: "settings.shifts.updated",
          }),
        }),
      );
    });
  });
});

