import { describe, expect, it } from "vitest";
import { formatINR } from "./format";

describe("formatINR", () => {
  it("groups in lakh and keeps the sign", () => {
    expect(formatINR(-150000)).toBe("-₹1,50,000");
    expect(formatINR(1234.5, { decimals: true })).toBe("₹1,234.50");
  });
  it("never shows a negative zero", () => {
    expect(formatINR(-0.3)).toBe("₹0");
    expect(formatINR(-0)).toBe("₹0");
    expect(formatINR(-0.3, { decimals: true })).toBe("-₹0.30");
  });
});
