import { AnalyticsView } from "@/features/analytics/AnalyticsView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Sales Analytics",
  "Analyse fuel volumes, revenue trends, payment mix, shifts, pump output and CA performance.",
);

export default function AnalyticsPage() {
  return <AnalyticsView />;
}
