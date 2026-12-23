import { describe, expect, it, vi } from "vitest";
import {
  createFuelDeliverySchema,
  createFuelPriceSchema,
  createTankDipSchema,
  updateTankAlertSchema,
} from "./stock.schema";
import {
  computeTankBookStock,
  sumNetSoldFromReadings,
} from "./stock.service";

vi.mock("server-only", () => ({}));

describe("stock schema validation", () => {
  it("enforces min alert threshold between 1000 and 38000 L", () => {
    expect(updateTankAlertSchema.safeParse({ minAlertLitres: 999 }).success).toBe(false);
    expect(updateTankAlertSchema.safeParse({ minAlertLitres: 1000 }).success).toBe(true);
    expect(updateTankAlertSchema.safeParse({ minAlertLitres: 25000 }).success).toBe(true);
    expect(updateTankAlertSchema.safeParse({ minAlertLitres: 38000 }).success).toBe(true);
    expect(updateTankAlertSchema.safeParse({ minAlertLitres: 38001 }).success).toBe(false);
    expect(updateTankAlertSchema.safeParse({}).success).toBe(false);
    expect(
      updateTankAlertSchema.safeParse({
        name: "HSD Tank 1",
        capacityLitres: 60000,
        openingStockLitres: 12000,
      }).success,
    ).toBe(true);
  });

  it("validates fuel delivery payload", () => {
    const valid = createFuelDeliverySchema.safeParse({
      tankId: "tank_1",
      supplierId: "sup_1",
      deliveryDate: "2026-12-22",
      tankerNo: "MH12AB1234",
      invoiceNo: "INV-1001",
      qtyLitres: 4000,
      rate: 94.5,
      paidAmount: 0,
    });
    expect(valid.success).toBe(true);

    const invalid = createFuelDeliverySchema.safeParse({
      tankId: "tank_1",
      supplierId: "sup_1",
      deliveryDate: "22-12-2026",
      tankerNo: "",
      invoiceNo: "INV-1001",
      qtyLitres: -100,
      rate: 94.5,
    });
    expect(invalid.success).toBe(false);
  });

  it("validates tank dip payload", () => {
    expect(
      createTankDipSchema.safeParse({
        tankId: "tank_1",
        businessDate: "2026-12-22",
        physicalDipLitres: 12500,
      }).success,
    ).toBe(true);

    expect(
      createTankDipSchema.safeParse({
        tankId: "tank_1",
        businessDate: "2026-12-22",
        physicalDipLitres: -1,
      }).success,
    ).toBe(false);
  });

  it("validates daily fuel price payload", () => {
    expect(
      createFuelPriceSchema.safeParse({
        fuelType: "MS",
        unit: "L",
        ratePerUnit: 103.5,
        effectiveFrom: "2026-12-22",
      }).success,
    ).toBe(true);

    expect(
      createFuelPriceSchema.safeParse({
        fuelType: "DIESEL",
        unit: "L",
        ratePerUnit: 90,
        effectiveFrom: "2026-12-22",
      }).success,
    ).toBe(false);
  });
});

describe("stock book stock invariant", () => {
  it("does NOT subtract testing fuel from tank book stock", () => {
    // Nozzle moved 105 L total, of which 5 L was testing (poured back into tank).
    // Net sold = 100 L.
    const netSold = sumNetSoldFromReadings([
      { openingMeter: 1000, closingMeter: 1105, testingQty: 5 },
    ]);
    expect(netSold).toBe(100);

    // Book stock = opening (10000) + delivered (4000) - netSold (100) = 13900
    // NOT 13895!
    const bookStock = computeTankBookStock(10000, 4000, netSold);
    expect(bookStock).toBe(13900);
  });

  it("ignores open readings without closingMeter", () => {
    const netSold = sumNetSoldFromReadings([
      { openingMeter: 500, closingMeter: null, testingQty: 5 },
      { openingMeter: 1000, closingMeter: 1200, testingQty: 10 },
    ]);
    expect(netSold).toBe(190);
  });
});

