import { loadEnvConfig } from "@next/env";
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { buildMariaDbPoolConfig } from "../src/server/db-config";
import { hashPassword } from "../src/server/modules/auth/password";

loadEnvConfig(process.cwd());

const STATION_CODE = "RSS-MANGOLPURI";

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. See .env.example.");

  const seedPassword = process.env.SEED_DEFAULT_PASSWORD;
  if (process.env.NODE_ENV === "production" && !seedPassword) {
    throw new Error("SEED_DEFAULT_PASSWORD must be set when seeding in production.");
  }
  const initialPassword = seedPassword ?? "ChangeMe@123";

  const prisma = new PrismaClient({ adapter: new PrismaMariaDb(buildMariaDbPoolConfig(url)) });

  try {
    // 1. Station
    const station = await prisma.station.upsert({
      where: { code: STATION_CODE },
      update: {},
      create: {
        code: STATION_CODE,
        name: "Ramashram Service Station",
        address: "Mangolpuri Ind. Area, Ph-1, Delhi",
        oilCompany: "IndianOil",
        timezone: "Asia/Kolkata",
      },
    });

    // 2. Shift Definitions (S1 06–14, S2 14–22, S3 22–06 overnight)
    const shifts = [
      { shiftNumber: 1, code: "S1", name: "Shift 1", startTime: "06:00", endTime: "14:00", isOvernight: false },
      { shiftNumber: 2, code: "S2", name: "Shift 2", startTime: "14:00", endTime: "22:00", isOvernight: false },
      { shiftNumber: 3, code: "S3", name: "Shift 3", startTime: "22:00", endTime: "06:00", isOvernight: true },
    ];
    for (const s of shifts) {
      await prisma.shiftDefinition.upsert({
        where: { stationId_shiftNumber: { stationId: station.id, shiftNumber: s.shiftNumber } },
        update: { name: s.name, startTime: s.startTime, endTime: s.endTime, isOvernight: s.isOvernight },
        create: { stationId: station.id, ...s },
      });
    }

    // 3. Initial Fuel Prices (effective-date versioned)
    const priceCount = await prisma.fuelPrice.count({ where: { stationId: station.id } });
    if (priceCount === 0) {
      const effectiveFrom = new Date("2025-02-19T00:00:00.000Z");
      await prisma.fuelPrice.createMany({
        data: [
          { stationId: station.id, fuelType: "MS", unit: "L", ratePerUnit: "94.77", effectiveFrom },
          { stationId: station.id, fuelType: "XP95", unit: "L", ratePerUnit: "101.90", effectiveFrom },
          { stationId: station.id, fuelType: "HSD", unit: "L", ratePerUnit: "87.67", effectiveFrom },
          { stationId: station.id, fuelType: "CNG", unit: "KG", ratePerUnit: "75.09", effectiveFrom },
        ],
      });
    }

    // 4. Underground Liquid Tanks (5 tanks — confirm exact litre capacities with owner; HSD drawn ~2x larger)
    const tankDefs = [
      { code: "ms1", name: "MS Tank 1", fuelType: "MS" as const, capacity: "40000.00", minAlert: "8000.00" },
      { code: "ms2", name: "MS Tank 2", fuelType: "MS" as const, capacity: "40000.00", minAlert: "8000.00" },
      { code: "ms3", name: "MS Tank 3", fuelType: "MS" as const, capacity: "40000.00", minAlert: "8000.00" },
      { code: "xp95", name: "XP95 Tank", fuelType: "XP95" as const, capacity: "40000.00", minAlert: "8000.00" },
      { code: "hsd", name: "HSD Tank", fuelType: "HSD" as const, capacity: "80000.00", minAlert: "15000.00" },
    ];
    const tankByCode = new Map<string, string>();
    for (const t of tankDefs) {
      const tank = await prisma.tank.upsert({
        where: { stationId_code: { stationId: station.id, code: t.code } },
        update: { name: t.name },
        create: {
          stationId: station.id,
          code: t.code,
          name: t.name,
          fuelType: t.fuelType,
          capacityLitres: t.capacity,
          openingStockLitres: "0.00",
          minAlertLitres: t.minAlert,
        },
      });
      tankByCode.set(t.code, tank.id);
    }

    // 5. Forecourt Pumps & Nozzles — exact `10.11.2025` blueprint tank mapping
    //    MS nozzle codes preserve non-sequential register numbering: MS 1..4, MS 9..20 (5–8 skipped).
    //    Confirm final individual nozzle-to-slot assignment with owner before go-live.
    const liquidPumps = [
      {
        number: 1,
        hardwareId: "RSS-DU-01",
        unitLabel: "Pump 1",
        rowNum: 1,
        nozzles: [
          { displayCode: "MS 1", fuelType: "MS" as const, side: "FRONT" as const, slot: 1, tankCode: "ms3" },
          { displayCode: "HSD 1", fuelType: "HSD" as const, side: "FRONT" as const, slot: 2, tankCode: "hsd" },
          { displayCode: "MS 2", fuelType: "MS" as const, side: "BACK" as const, slot: 3, tankCode: "ms3" },
          { displayCode: "HSD 2", fuelType: "HSD" as const, side: "BACK" as const, slot: 4, tankCode: "hsd" },
        ],
      },
      {
        number: 2,
        hardwareId: "RSS-DU-02",
        unitLabel: "Pump 2",
        rowNum: 1,
        nozzles: [
          { displayCode: "MS 9", fuelType: "MS" as const, side: "FRONT" as const, slot: 1, tankCode: "ms2" },
          { displayCode: "XP 1", fuelType: "XP95" as const, side: "FRONT" as const, slot: 2, tankCode: "xp95" },
          { displayCode: "MS 10", fuelType: "MS" as const, side: "BACK" as const, slot: 3, tankCode: "ms2" },
          { displayCode: "XP 2", fuelType: "XP95" as const, side: "BACK" as const, slot: 4, tankCode: "xp95" },
        ],
      },
      {
        number: 3,
        hardwareId: "RSS-DU-03",
        unitLabel: "Pump 3",
        rowNum: 1,
        nozzles: [
          { displayCode: "MS 3", fuelType: "MS" as const, side: "FRONT" as const, slot: 1, tankCode: "ms1" },
          { displayCode: "HSD 3", fuelType: "HSD" as const, side: "FRONT" as const, slot: 2, tankCode: "hsd" },
          { displayCode: "MS 4", fuelType: "MS" as const, side: "BACK" as const, slot: 3, tankCode: "ms1" },
          { displayCode: "HSD 4", fuelType: "HSD" as const, side: "BACK" as const, slot: 4, tankCode: "hsd" },
        ],
      },
      {
        number: 4,
        hardwareId: "RSS-DU-04",
        unitLabel: "Pump 4",
        rowNum: 2,
        nozzles: [
          { displayCode: "MS 11", fuelType: "MS" as const, side: "FRONT" as const, slot: 1, tankCode: "ms1" },
          { displayCode: "XP 3", fuelType: "XP95" as const, side: "FRONT" as const, slot: 2, tankCode: "xp95" },
          { displayCode: "MS 12", fuelType: "MS" as const, side: "BACK" as const, slot: 3, tankCode: "ms1" },
          { displayCode: "XP 4", fuelType: "XP95" as const, side: "BACK" as const, slot: 4, tankCode: "xp95" },
        ],
      },
      {
        number: 5,
        hardwareId: "RSS-DU-05",
        unitLabel: "Pump 5",
        rowNum: 2,
        nozzles: [
          { displayCode: "MS 13", fuelType: "MS" as const, side: "FRONT" as const, slot: 1, tankCode: "ms3" },
          { displayCode: "MS 14", fuelType: "MS" as const, side: "FRONT" as const, slot: 2, tankCode: "ms2" },
          { displayCode: "MS 15", fuelType: "MS" as const, side: "BACK" as const, slot: 3, tankCode: "ms3" },
          { displayCode: "MS 16", fuelType: "MS" as const, side: "BACK" as const, slot: 4, tankCode: "ms2" },
        ],
      },
      {
        number: 6,
        hardwareId: "RSS-DU-06",
        unitLabel: "Pump 6",
        rowNum: 2,
        nozzles: [
          { displayCode: "MS 17", fuelType: "MS" as const, side: "FRONT" as const, slot: 1, tankCode: "ms2" },
          { displayCode: "MS 18", fuelType: "MS" as const, side: "FRONT" as const, slot: 2, tankCode: "ms1" },
          { displayCode: "MS 19", fuelType: "MS" as const, side: "BACK" as const, slot: 3, tankCode: "ms2" },
          { displayCode: "MS 20", fuelType: "MS" as const, side: "BACK" as const, slot: 4, tankCode: "ms1" },
        ],
      },
    ];

    for (const p of liquidPumps) {
      const pump = await prisma.pump.upsert({
        where: { stationId_hardwareId: { stationId: station.id, hardwareId: p.hardwareId } },
        update: { unitLabel: p.unitLabel, rowNum: p.rowNum },
        create: {
          stationId: station.id,
          number: p.number,
          hardwareId: p.hardwareId,
          unitLabel: p.unitLabel,
          pumpType: "LIQUID",
          rowNum: p.rowNum,
          status: "ACTIVE",
        },
      });
      for (const n of p.nozzles) {
        const tankId = tankByCode.get(n.tankCode);
        if (!tankId) throw new Error(`Missing tank for code ${n.tankCode}`);
        await prisma.nozzle.upsert({
          where: { pumpId_displayCode: { pumpId: pump.id, displayCode: n.displayCode } },
          update: { tankId, fuelType: n.fuelType, side: n.side, slot: n.slot },
          create: {
            pumpId: pump.id,
            displayCode: n.displayCode,
            fuelType: n.fuelType,
            side: n.side,
            slot: n.slot,
            tankId,
          },
        });
      }
    }

    // 6. CNG Dispenser Units (real register has 6 active rows: CNG-1..4 + CNG-1..2)
    const cngUnits = [
      {
        number: 101,
        hardwareId: "RSS-CNG-01",
        unitLabel: "CNG Unit 1",
        nozzles: ["CNG-1", "CNG-2", "CNG-3", "CNG-4"],
      },
      {
        number: 102,
        hardwareId: "RSS-CNG-02",
        unitLabel: "CNG Unit 2",
        nozzles: ["CNG-1", "CNG-2"],
      },
    ];
    for (const u of cngUnits) {
      const pump = await prisma.pump.upsert({
        where: { stationId_hardwareId: { stationId: station.id, hardwareId: u.hardwareId } },
        update: { unitLabel: u.unitLabel },
        create: {
          stationId: station.id,
          number: u.number,
          hardwareId: u.hardwareId,
          unitLabel: u.unitLabel,
          pumpType: "CNG",
          rowNum: 3,
          status: "ACTIVE",
        },
      });
      for (let i = 0; i < u.nozzles.length; i++) {
        const displayCode = u.nozzles[i]!;
        await prisma.nozzle.upsert({
          where: { pumpId_displayCode: { pumpId: pump.id, displayCode } },
          update: {},
          create: {
            pumpId: pump.id,
            displayCode,
            fuelType: "CNG",
            slot: i + 1,
            tankId: null,
            cngCascadeCode: u.hardwareId,
          },
        });
      }
    }

    // 7. NFR (`COLD DRINKS`) Starter SKUs from real register Page 2 (19/02/25)
    const nfrItems = [
      { skuCode: "NFR-WATER", name: "WATER", category: "WATER" as const, defaultRate: "20.00" },
      { skuCode: "NFR-COKE-40", name: "COKE - 40", category: "COLD_DRINKS" as const, defaultRate: "40.00" },
      { skuCode: "NFR-COKE-20", name: "COKE - 20", category: "COLD_DRINKS" as const, defaultRate: "20.00" },
      { skuCode: "NFR-BATTERY-1", name: "BATTERY - 1", category: "BATTERY_WATER" as const, defaultRate: "20.00" },
      { skuCode: "NFR-BATTERY-5", name: "BATTERY - 5", category: "BATTERY_WATER" as const, defaultRate: "60.00" },
    ];
    for (const item of nfrItems) {
      await prisma.nfrProduct.upsert({
        where: { stationId_skuCode: { stationId: station.id, skuCode: item.skuCode } },
        update: { name: item.name, defaultRate: item.defaultRate },
        create: { stationId: station.id, ...item },
      });
    }

    // 7b. Default Fuel Supplier (dummy starter record for tanker deliveries)
    await prisma.supplier.upsert({
      where: { id: "sup_iocl_001" },
      update: {},
      create: {
        id: "sup_iocl_001",
        stationId: station.id,
        name: "Indian Oil Corporation Ltd (IOCL)",
        contact: "Depot Manager",
        phone: "9876543210",
        type: "FUEL",
      },
    });

    // 8. Seed Employees + 4 Role Accounts (`OWNER`, `MANAGER`, `CASHIER`, `CA`)
    const today = new Date("2025-02-19T00:00:00.000Z");
    const staff = [
      {
        empCode: "RSS-EM-001",
        name: "Station Owner",
        role: "MANAGER" as const,
        designation: "Owner",
        monthlyGross: "0.00",
        email: "owner@ramashram.local",
        userRole: "OWNER" as const,
      },
      {
        empCode: "RSS-EM-101",
        name: "Rajesh Malhotra",
        role: "MANAGER" as const,
        designation: "Station Manager",
        monthlyGross: "38000.00",
        email: "manager@ramashram.local",
        userRole: "MANAGER" as const,
      },
      {
        empCode: "RSS-EM-120",
        name: "Harish Mehra",
        role: "CASHIER" as const,
        designation: "Senior Cashier",
        monthlyGross: "22000.00",
        email: "cashier@ramashram.local",
        userRole: "CASHIER" as const,
      },
      {
        empCode: "RSS-CA-111",
        name: "Rakesh Bisht",
        role: "CA" as const,
        designation: "Customer Attendant",
        monthlyGross: "15500.00",
        email: "ca@ramashram.local",
        userRole: "CA" as const,
      },
    ];

    const passwordHash = hashPassword(initialPassword);
    for (const s of staff) {
      const employee = await prisma.employee.upsert({
        where: { stationId_empCode: { stationId: station.id, empCode: s.empCode } },
        update: { name: s.name, designation: s.designation },
        create: {
          stationId: station.id,
          empCode: s.empCode,
          name: s.name,
          role: s.role,
          designation: s.designation,
          joinedAt: today,
          monthlyGross: s.monthlyGross,
          status: "ACTIVE",
        },
      });

      await prisma.user.upsert({
        where: { email: s.email },
        update: { role: s.userRole, employeeId: employee.id, fullName: s.name },
        create: {
          stationId: station.id,
          employeeId: employee.id,
          email: s.email,
          passwordHash,
          fullName: s.name,
          role: s.userRole,
          isActive: true,
        },
      });
    }

    console.log("Seed complete for Ramashram Service Station.");
    console.log("Default logins (password from SEED_DEFAULT_PASSWORD or dev fallback):");
    console.log("  OWNER:   owner@ramashram.local");
    console.log("  MANAGER: manager@ramashram.local");
    console.log("  CASHIER: cashier@ramashram.local");
    console.log("  CA:      ca@ramashram.local");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});

