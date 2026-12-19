import { PurchasesView } from "@/features/purchases/PurchasesView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Purchases & Suppliers",
  "Track fuel tanker receipts, supplier invoices, outstanding payments and vendor contacts.",
);

export default function PurchasesPage() {
  return <PurchasesView />;
}
