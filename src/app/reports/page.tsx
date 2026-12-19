import { ReportsView } from "@/features/reports/ReportsView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Reports & Daily Statement",
  "Generate a printable A4 daily sales, stock, cash, credit and expense statement and export CSV.",
);

export default function ReportsPage() {
  return <ReportsView />;
}
