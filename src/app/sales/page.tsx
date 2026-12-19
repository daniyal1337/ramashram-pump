import { SalesView } from "@/features/sales/SalesView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Day Sales & Shift Closing",
  "6-step Day Sales workflow, 24-nozzle meter closing, CA sales, testing and day closing.",
);

export default function SalesPage() {
  return <SalesView />;
}
