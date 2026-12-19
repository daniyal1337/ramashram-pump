import { ExpensesView } from "@/features/expenses/ExpensesView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Expenses",
  "Record and filter station expenses by category, payment method, receipts and staff member.",
);

export default function ExpensesPage() {
  return <ExpensesView />;
}
