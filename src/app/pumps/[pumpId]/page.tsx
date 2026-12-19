import type { Metadata } from "next";
import { PumpDetailView } from "@/features/pumps/PumpDetailView";
import { pageMetadata } from "@/lib/metadata";

interface PageProps {
  params: Promise<{ pumpId: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { pumpId } = await params;
  return pageMetadata(
    `Pump ${pumpId} Details`,
    "Nozzle-to-tank configuration, assigned CAs and meter readings.",
  );
}

export default async function PumpDetailPage({ params }: PageProps) {
  const { pumpId } = await params;
  return <PumpDetailView pumpId={pumpId} />;
}
