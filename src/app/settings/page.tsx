import { SettingsView } from "@/features/settings/SettingsView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Station Settings",
  "Configure business identity, retail fuel prices, shift timings and demonstration data.",
);

export default function SettingsPage() {
  return <SettingsView />;
}
