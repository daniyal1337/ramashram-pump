import { DashboardView } from "@/features/dashboard/DashboardView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Dashboard",
  "Live overview of Ramashram Service Station sales, tanks, cash, credit and operations.",
);

export default function DashboardPage() {
  return <DashboardView />;
}
