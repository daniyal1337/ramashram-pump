import { CAProfileView } from "@/features/ca/CAProfileView";
import { pageMetadata } from "@/lib/metadata";

interface PageProps {
  params: Promise<{ caId: string }>;
}

export const metadata = pageMetadata(
  "CA Profile & Settlement",
  "View attendant pump duties, daily sales, cash balance, documents, attendance and salary.",
);

export default async function CAProfilePage({ params }: PageProps) {
  const { caId } = await params;
  return <CAProfileView caId={caId} />;
}
