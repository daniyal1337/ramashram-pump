"use client";

import { useApp } from "@/store/app-store";
import { Empty, PageHeader } from "@/components/shared/kit";
import { EmployeeProfile } from "@/features/employees/EmployeeProfile";

export function CAProfileView({ caId }: { caId: string }) {
  const employee = useApp((s) => s.employees.find((e) => e.id === caId && e.role === "CA"));
  const role = useApp((s) => s.role);
  if (!employee)
    return <Empty title="CA profile not found" hint="Choose an attendant from the CA directory." />;
  return (
    <>
      <PageHeader
        title={role === "ca" ? "My Profile" : "CA Profile & Daily Settlement"}
        subtitle={`${employee.empId} · ${employee.designation}`}
        back={role === "ca" ? "/" : "/ca"}
      />
      <EmployeeProfile employee={employee} />
    </>
  );
}
