import { EmployeesView } from "@/features/employees/EmployeesView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Employees & Salary",
  "Manage staff profiles, attendance, employment documents, advances and monthly salary payments.",
);

export default function EmployeesPage() {
  return <EmployeesView />;
}
