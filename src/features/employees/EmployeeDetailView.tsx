"use client";

import { useApp } from "@/store/app-store";
import { Empty, PageHeader } from "@/components/shared/kit";
import { EmployeeProfile } from "@/features/employees/EmployeeProfile";

export function EmployeeDetailView({ employeeId }: { employeeId: string }) {
  const employee = useApp((s) => s.employees.find((e) => e.id === employeeId));
  if (!employee)
    return (
      <Empty
        title="Employee not found"
        hint="Return to the staff directory and choose another employee."
      />
    );
  return (
    <>
      <PageHeader
        title="Employee Profile & Payroll"
        subtitle={`${employee.empId} · ${employee.designation}`}
        back="/employees"
      />
      <EmployeeProfile employee={employee} />
    </>
  );
}
