import type { Metadata } from "next";
import { TankDetailView } from "@/features/stock/TankDetailView";
import { pageMetadata } from "@/lib/metadata";

interface PageProps {
  params: Promise<{ tankId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { tankId } = await params;
  return pageMetadata(
    `Tank ${tankId.toUpperCase()}`,
    "Detailed underground tank book stock, physical dip reading, and delivery ledger.",
  );
}

export default async function TankDetailPage({ params }: PageProps) {
  const { tankId } = await params;
  return <TankDetailView tankId={tankId} />;
}
