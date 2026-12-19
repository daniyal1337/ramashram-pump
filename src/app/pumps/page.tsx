import { PumpsView } from "@/features/pumps/PumpsView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Pump Stations · Forecourt Layout",
  "Interactive top-down 6-pump, 24-nozzle forecourt map of Ramashram Service Station.",
);

export default function PumpsPage() {
  return <PumpsView />;
}
