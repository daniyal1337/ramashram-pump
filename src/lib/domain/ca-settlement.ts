import type {
  CAAccountType,
  CAHandoverReading,
  SettlementTesting,
  TestingKind,
} from "@/data/types";

export const ACCOUNT_LABEL: Record<CAAccountType, string> = {
  BA: "Basic Account (BA)",
  CA: "Cashier Account (CA)",
};

export const TESTING_KIND_LABEL: Record<TestingKind, string> = {
  tank: "Tank Testing",
  customer: "Customer Testing",
};

const r2 = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

export interface SettlementInput {
  accountType: CAAccountType;
  testing: SettlementTesting[];
  cashDeposit: number;
  digital: number;
  cashPayable: number;
  lubricantSales: number;
  creditRecovery: number;
  creditSales: number;
  nfrPuc: number;
  nfrStore: number;
}

export interface SettlementRow {
  nozzleId: string;
  opening: number;
  closing: number;
  gross: number;
  testing: number;
  litres: number;
  rate: number;
  amount: number;
}

/**
 * Settles one CA's segment from the handover meters.
 *
 * Fuel sales (₹) = Σ (closing − opening − testing) × rate.
 * Basic Account:   total due = fuel sales.
 * Cashier Account: total due = fuel sales + lubricants + credit recovery + NFR − credit sales.
 * Shortage = total due − (cash deposited + digital + balance cash payable).
 */
export function computeSettlement(readings: CAHandoverReading[], input: SettlementInput) {
  const rows: SettlementRow[] = readings.map((r) => {
    const gross = r2(r.closing - r.opening);
    const testing = r2(
      input.testing.filter((t) => t.nozzleId === r.nozzleId).reduce((a, t) => a + (t.qty || 0), 0),
    );
    const litres = r2(gross - testing);
    return {
      nozzleId: r.nozzleId,
      opening: r.opening,
      closing: r.closing,
      gross,
      testing,
      litres,
      rate: r.rate,
      amount: r2(litres * r.rate),
    };
  });

  const testingByKind = (kind: TestingKind) =>
    r2(input.testing.filter((t) => t.kind === kind).reduce((a, t) => a + (t.qty || 0), 0));

  const totalLitres = r2(rows.reduce((a, x) => a + x.litres, 0));
  const salesAmount = r2(rows.reduce((a, x) => a + x.amount, 0));
  const isCashier = input.accountType === "CA";
  const extras = isCashier
    ? r2(
        input.lubricantSales +
          input.creditRecovery +
          input.nfrPuc +
          input.nfrStore -
          input.creditSales,
      )
    : 0;
  const totalDue = r2(salesAmount + extras);
  const received = r2(input.cashDeposit + input.digital + input.cashPayable);
  const shortage = r2(totalDue - received);

  return {
    rows,
    tankTesting: testingByKind("tank"),
    customerTesting: testingByKind("customer"),
    totalLitres,
    salesAmount,
    extras,
    totalDue,
    received,
    shortage,
    /** A nozzle whose testing is more than the fuel that went through it. */
    overTested: rows.find((x) => x.litres < 0)?.nozzleId ?? null,
  };
}
