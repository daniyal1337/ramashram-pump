import { describe, expect, it } from "vitest";
import type { CreditCustomer, CreditTxn } from "@/data/types";
import { buildStatement } from "@/features/credit/statement";

const cust: CreditCustomer = {
  id: "c1",
  name: "Kamata",
  contactPerson: "K",
  phone: "9910628477",
  vehicles: [],
  openingBalance: 1000,
  limit: 50000,
  since: "2026-01-01",
  address: "",
};
const tx = (date: string, kind: "purchase" | "payment", amount: number): CreditTxn => ({
  id: `${date}-${kind}-${amount}`,
  customerId: "c1",
  date,
  kind,
  amount,
});
const txns = [
  tx("2026-12-01", "purchase", 500),
  tx("2026-12-10", "payment", 1200),
  tx("2026-12-15", "purchase", 800),
  tx("2026-12-20", "purchase", 300),
  { ...tx("2026-12-20", "purchase", 999), customerId: "other" },
];

describe("buildStatement", () => {
  it("carries opening balance and running balance for the period", () => {
    const st = buildStatement(cust, txns, "2026-12-05", "2026-12-31");
    expect(st.opening).toBe(1500);
    expect(st.rows.map((r) => r.balance)).toEqual([300, 1100, 1400]);
    expect(st.purchases).toBe(1100);
    expect(st.payments).toBe(1200);
    expect(st.closing).toBe(1400);
  });
  it("finds the oldest unpaid sale (FIFO)", () => {
    const st = buildStatement(cust, txns, "2026-12-01", "2026-12-31");
    // 1200 paid clears opening 1000 + 200 of the 12-01 sale -> 12-01 still partly due
    expect(st.dueSince).toBe("2026-12-01");
  });
});
