import { DailySheetView } from "@/features/daily-sheet/DailySheetView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Daily Sheet",
  "Generate, edit, save and print the Ramashram Service Station daily register sheet.",
);

export default function DailySheetPage() {
  return <DailySheetView />;
}
