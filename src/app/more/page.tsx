import { MoreView } from "@/features/more/MoreView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "All modules",
  "Open any module of the Ramashram Petrol Pump Manager.",
);

export default function MorePage() {
  return <MoreView />;
}
