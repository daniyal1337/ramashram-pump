import { CAMembersView } from "@/features/ca/CAMembersView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "CA Members",
  "View customer attendant assignments, shift sales, cash settlements and individual profiles.",
);

export default function CAMembersPage() {
  return <CAMembersView />;
}
