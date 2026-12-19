import { RemindersView } from "@/features/reminders/RemindersView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Reminders",
  "Schedule tank refills, licence renewals, maintenance, salary, collections and shift reminders.",
);

export default function RemindersPage() {
  return <RemindersView />;
}
