import { CashView } from "@/features/cash/CashView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Cash & Deposits",
  "Manage Owner/Cashier cash drawer, physical cash reconciliation, and CA cash deposit approvals.",
);

export default function CashPage() {
  return <CashView />;
}
