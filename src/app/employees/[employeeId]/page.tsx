import { EmployeeDetailView } from "@/features/employees/EmployeeDetailView";
import { pageMetadata } from "@/lib/metadata";

interface PageProps {
  params: Promise<{ employeeId: string }>;
}

export const metadata = pageMetadata(
  "Employee Profile & Payroll",
  "Manage employee attendance, salary calculation, payment history and verified documents.",
);

export default async function EmployeeDetailPage({ params }: PageProps) {
  const { employeeId } = await params;
  return <EmployeeDetailView employeeId={employeeId} />;
}
