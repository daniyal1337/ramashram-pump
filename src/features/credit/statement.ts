import type { CreditCustomer, CreditTxn } from "@/data/types";

export interface StatementRow {
  txn: CreditTxn;
  debit: number; // fuel taken on credit
  credit: number; // payment received
  balance: number; // running balance after this row
}

export interface Statement {
  customer: CreditCustomer;
  from: string;
  to: string;
  opening: number;
  rows: StatementRow[];
  purchases: number;
  payments: number;
  litres: number;
  closing: number;
  lastPayment: CreditTxn | null;
  /** Oldest credit sale not yet covered by payments (FIFO), if any is still pending. */
  dueSince: string | null;
}

const byDate = (a: CreditTxn, b: CreditTxn) =>
  a.date.localeCompare(b.date) || (a.kind === b.kind ? 0 : a.kind === "purchase" ? -1 : 1);

/** Ledger statement for one customer between two YYYY-MM-DD dates (inclusive). */
export function buildStatement(
  customer: CreditCustomer,
  allTxns: CreditTxn[],
  from: string,
  to: string,
): Statement {
  const txns = allTxns.filter((t) => t.customerId === customer.id).sort(byDate);

  let opening = customer.openingBalance;
  for (const t of txns) {
    if (t.date >= from) break;
    opening += t.kind === "purchase" ? t.amount : -t.amount;
  }

  let bal = opening;
  let purchases = 0;
  let payments = 0;
  let litres = 0;
  const rows: StatementRow[] = [];
  for (const t of txns) {
    if (t.date < from || t.date > to) continue;
    const debit = t.kind === "purchase" ? t.amount : 0;
    const credit = t.kind === "payment" ? t.amount : 0;
    bal += debit - credit;
    purchases += debit;
    payments += credit;
    litres += t.litres ?? 0;
    rows.push({ txn: t, debit, credit, balance: bal });
  }

  const upTo = txns.filter((t) => t.date <= to);
  const lastPayment = [...upTo].reverse().find((t) => t.kind === "payment") ?? null;

  // FIFO: payments clear the opening balance first, then the oldest sales.
  let paid = upTo.filter((t) => t.kind === "payment").reduce((a, t) => a + t.amount, 0);
  paid -= customer.openingBalance;
  let dueSince: string | null = paid < 0 ? customer.since : null;
  if (!dueSince) {
    for (const t of upTo.filter((x) => x.kind === "purchase")) {
      paid -= t.amount;
      if (paid < 0) {
        dueSince = t.date;
        break;
      }
    }
  }

  return {
    customer,
    from,
    to,
    opening,
    rows,
    purchases,
    payments,
    litres,
    closing: bal,
    lastPayment,
    dueSince: bal > 0 ? dueSince : null,
  };
}
