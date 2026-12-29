import { describe, expect, it } from "vitest";
import {
  caBalance,
  closingBookStock,
  creditBalance,
  deliveryFits,
  grossSale,
  netSale,
  recommendedRefill,
  stockVariation,
  minStockRefill,
} from "./calc";

describe("stock formulas", () => {
  it("fills a tank only up to its minimum stock", () => {
    expect(minStockRefill(25000, 10000)).toBe(15000);
    expect(minStockRefill(25000, 24999.4)).toBe(1);
    expect(minStockRefill(25000, 25000)).toBe(0);
    expect(minStockRefill(25000, 30000)).toBe(0);
  });

  it("closing book stock = opening + received − sold − testing", () => {
    expect(closingBookStock(20000, 12000, 6500, 15)).toBe(25485);
  });
  it("stock variation is physical minus book (negative = shortage)", () => {
    expect(stockVariation(25400, 25485)).toBe(-85);
  });
  it("blocks deliveries that exceed the 40,000 L tank capacity", () => {
    expect(deliveryFits(40000, 30000, 12000)).toBe(false);
    expect(deliveryFits(40000, 28000, 12000)).toBe(true);
  });
  it("recommends refills in 4,000 L compartments up to 95% of capacity", () => {
    expect(recommendedRefill(40000, 9000)).toBe(28000);
  });
});

describe("meter sale formulas", () => {
  it("gross sale = closing − opening", () => {
    expect(grossSale(1023376.62, 1028432.6)).toBeCloseTo(5055.98, 2);
  });
  it("net sale = gross − testing", () => {
    expect(netSale(1000, 1500, 5)).toBe(495);
  });
  it("an unclosed meter has no sale", () => {
    expect(grossSale(1000, null)).toBe(0);
  });
});

describe("accounting formulas", () => {
  it("CA balance = sale − cash deposited − UPI − card − credit", () => {
    expect(caBalance(100000, { cashDeposited: 60000, upi: 25000, card: 5000, credit: 8000 })).toBe(
      2000,
    );
  });
  it("credit balance = previous + purchase − deposit", () => {
    expect(creditBalance(79504, 13000, 0)).toBe(92504);
  });
});
