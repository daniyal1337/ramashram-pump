import { CustomerDetailView } from "@/features/credit/CustomerDetailView";
import { pageMetadata } from "@/lib/metadata";

interface PageProps {
  params: Promise<{ customerId: string }>;
}

export const metadata = pageMetadata(
  "Customer Credit Account",
  "Review customer credit balance, vehicle fuel purchases, payments and full ledger activity.",
);

export default async function CustomerDetailPage({ params }: PageProps) {
  const { customerId } = await params;
  return <CustomerDetailView customerId={customerId} />;
}
