import { AssignView } from "@/features/pumps/AssignView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Assign CA",
  "Assign Customer Attendants to pumps and nozzle pairs across shifts.",
);

export default function AssignPage() {
  return <AssignView />;
}
