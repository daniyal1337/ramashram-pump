import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  EXPENSE_CATEGORIES,
  createExpenseSchema,
  expensesOverviewQuerySchema,
  updateExpenseSchema,
} from "./expenses.schema";
import { buildExpenseAggregates } from "./expenses.service";

describe("expenses schema validation", () => {
  it("accepts valid overview query filters", () => {
    const parsed = expensesOverviewQuerySchema.parse({
      businessDate: "2026-12-29",
      search: "bulb",
      category: "Electricity",
      method: "cash",
    });
    expect(parsed.businessDate).toBe("2026-12-29");
    expect(parsed.search).toBe("bulb");
    expect(parsed.category).toBe("Electricity");
    expect(parsed.method).toBe("CASH");
  });

  it("rejects invalid category or negative amount", () => {
    expect(() =>
      createExpenseSchema.parse({
        category: "Invalid",
        description: "Test",
        amount: 100,
        method: "CASH",
      }),
    ).toThrow();

    expect(() =>
      createExpenseSchema.parse({
        category: "Cleaning",
        description: "Broom",
        amount: -50,
        method: "CASH",
      }),
    ).toThrow();
  });

  it("requires at least one field in updateExpenseSchema", () => {
    expect(() => updateExpenseSchema.parse({})).toThrow();
    const parsed = updateExpenseSchema.parse({ amount: 250 });
    expect(parsed.amount).toBe(250);
  });
});

describe("buildExpenseAggregates", () => {
  it("computes summary KPIs and all 8 category totals", () => {
    const result = buildExpenseAggregates(
      [
        {
          businessDate: new Date("2026-12-29T00:00:00.000Z"),
          category: "Electricity",
          method: "BANK",
          hasReceipt: true,
          amount: 1200,
        },
        {
          businessDate: new Date("2026-12-29T00:00:00.000Z"),
          category: "Cleaning",
          method: "CASH",
          hasReceipt: false,
          amount: 350.5,
        },
        {
          businessDate: new Date("2026-12-28T00:00:00.000Z"),
          category: "Cleaning",
          method: "CASH",
          hasReceipt: true,
          amount: 149.5,
        },
      ],
      "2026-12-29",
    );

    expect(result.summary).toEqual({
      todayAmount: 1550.5,
      todayCount: 2,
      totalAmount: 1700,
      totalCount: 3,
      cashExpensesAmount: 500,
      withReceiptsCount: 2,
      totalForReceiptsCount: 3,
      missingReceiptsCount: 1,
    });

    expect(result.byCategory).toHaveLength(EXPENSE_CATEGORIES.length);
    const cleaning = result.byCategory.find((c) => c.category === "Cleaning");
    expect(cleaning).toEqual({ category: "Cleaning", amount: 500, count: 2 });
    const repairs = result.byCategory.find((c) => c.category === "Repairs");
    expect(repairs).toEqual({ category: "Repairs", amount: 0, count: 0 });
  });
});

