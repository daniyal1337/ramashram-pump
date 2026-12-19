"use client";

import * as React from "react";
import Link from "next/link";
import { CalendarCheck, Plus, Search, UserRoundCheck, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { netSalary } from "@/lib/domain/calc";
import { formatINR } from "@/lib/format";
import {
  Avatar,
  Card,
  DataTable,
  Field,
  Input,
  NativeSelect,
  PageHeader,
  Pill,
  Stat,
} from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import {
  EmployeeDocPicker,
  initialDraftDocs,
  toEmpDocuments,
  type DraftDoc,
} from "@/features/employees/EmployeeDocPicker";
import { TODAY } from "@/data/mock";
import { Button } from "@/components/ui/button";
import type { EmployeeRole } from "@/data/types";

export function EmployeesView() {
  const s = useApp();
  const [query, setQuery] = React.useState("");
  const [role, setRole] = React.useState("All");
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [empRole, setEmpRole] = React.useState<EmployeeRole>("CA");
  const [designation, setDesignation] = React.useState("Customer Attendant");
  const [phone, setPhone] = React.useState("");
  const [salary, setSalary] = React.useState("15000");
  const [address, setAddress] = React.useState("");
  const [docs, setDocs] = React.useState<DraftDoc[]>(() => initialDraftDocs());
  const rows = s.employees.filter(
    (e) =>
      (role === "All" || e.role === role) &&
      `${e.name} ${e.empId} ${e.phone}`.toLowerCase().includes(query.toLowerCase()),
  );
  const payroll = s.employees
    .filter((e) => e.status !== "inactive")
    .reduce(
      (a, e) =>
        a +
        netSalary({
          monthly: e.monthlySalary,
          daysInMonth: 30,
          daysPresent: e.daysPresent,
          incentives: e.incentives,
          bonus: e.bonus,
          advance: e.advance,
          deductions: e.deductions,
        }),
      0,
    );
  const resetForm = () => {
    setName("");
    setPhone("");
    setAddress("");
    setSalary("15000");
    setEmpRole("CA");
    setDesignation("Customer Attendant");
    setDocs(initialDraftDocs());
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || Number(salary) <= 0) {
      toast.error("Enter employee name, phone and valid salary.");
      return;
    }
    const documents = toEmpDocuments(docs, TODAY);
    const uploadedCount = documents.filter((d) => d.fileUrl).length;
    s.addEmployee({
      name: name.trim(),
      role: empRole,
      designation: designation.trim() || empRole,
      phone: phone.trim(),
      joined: TODAY,
      status: "active",
      monthlySalary: Number(salary),
      daysPresent: 0,
      leaves: 0,
      advance: 0,
      deductions: 0,
      incentives: 0,
      bonus: 0,
      salaryHistory: [],
      documents,
      address: address.trim(),
      shortageHistory: Array(10).fill(0),
    });
    toast.success(
      uploadedCount
        ? `${name.trim()} added with ${uploadedCount} document${uploadedCount > 1 ? "s" : ""}`
        : `${name.trim()} added to staff`,
    );
    setOpen(false);
    resetForm();
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Employees & Salary"
        subtitle={`${s.employees.length} staff records · attendance, documents and payroll`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add Employee
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Total Staff" value={s.employees.length} icon={Users} tone="primary" />
        <Stat
          label="Active Today"
          value={s.employees.filter((e) => e.status === "active").length}
          icon={UserRoundCheck}
          tone="success"
        />
        <Stat
          label="Days Present Recorded"
          value={s.employees.reduce((a, e) => a + e.daysPresent, 0)}
          icon={CalendarCheck}
          tone="accent"
        />
        <Stat
          label="Net Payroll Payable"
          value={formatINR(payroll)}
          sub="Attendance adjusted · advances deducted"
          icon={Wallet}
          tone="warning"
        />
      </div>
      <Card>
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search name, employee ID or phone…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <NativeSelect className="sm:w-44" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="All">All roles</option>
            <option>CA</option>
            <option>Cashier</option>
            <option>Manager</option>
            <option>Supervisor</option>
            <option>Other</option>
          </NativeSelect>
        </div>
        <DataTable
          rows={rows}
          rowKey={(e) => e.id}
          cols={[
            {
              key: "name",
              head: "Employee",
              cell: (e) => (
                <Link href={`/employees/${e.id}`} className="flex items-center gap-2.5">
                  <Avatar name={e.name} size="sm" />
                  <span>
                    <span className="block font-medium">{e.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {e.empId} · {e.designation}
                    </span>
                  </span>
                </Link>
              ),
            },
            { key: "role", head: "Role", cell: (e) => <Pill tone="primary">{e.role}</Pill> },
            {
              key: "attendance",
              head: "Attendance",
              cell: (e) => `${e.daysPresent}/30 days · ${e.leaves} leave`,
            },
            {
              key: "docs",
              head: "Documents",
              cell: (e) => (
                <Pill
                  tone={e.documents.every((d) => d.status === "verified") ? "success" : "warning"}
                >
                  {e.documents.filter((d) => d.status === "verified").length}/{e.documents.length}{" "}
                  verified
                </Pill>
              ),
            },
            {
              key: "gross",
              head: "Gross",
              align: "right",
              cell: (e) => formatINR(e.monthlySalary),
            },
            {
              key: "net",
              head: "Net payable",
              align: "right",
              cell: (e) => (
                <b>
                  {formatINR(
                    netSalary({
                      monthly: e.monthlySalary,
                      daysInMonth: 30,
                      daysPresent: e.daysPresent,
                      incentives: e.incentives,
                      bonus: e.bonus,
                      advance: e.advance,
                      deductions: e.deductions,
                    }),
                  )}
                </b>
              ),
            },
          ]}
          mobile={(e) => (
            <Link href={`/employees/${e.id}`} className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Avatar name={e.name} size="sm" />
                <div>
                  <div className="text-sm font-semibold">{e.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {e.designation} · {e.daysPresent}/30 days
                  </div>
                </div>
              </div>
              <div className="text-right">
                <div className="num text-sm font-semibold">{formatINR(e.monthlySalary)}</div>
                <Pill tone={e.status === "active" ? "success" : "warning"}>{e.status}</Pill>
              </div>
            </Link>
          )}
        />
      </Card>
      <FormSheet
        wide
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) resetForm();
        }}
        title="Add Employee"
        description="Create a staff record and upload PDF or image documents."
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="employee-form" className="flex-1">
              Add Employee
            </Button>
          </>
        }
      >
        <form id="employee-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Full Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role">
              <NativeSelect
                value={empRole}
                onChange={(e) => {
                  const r = e.target.value as EmployeeRole;
                  setEmpRole(r);
                  setDesignation(r === "CA" ? "Customer Attendant" : r);
                }}
              >
                <option>CA</option>
                <option>Cashier</option>
                <option>Manager</option>
                <option>Supervisor</option>
                <option>Other</option>
              </NativeSelect>
            </Field>
            <Field label="Monthly Salary (₹)">
              <Input
                type="number"
                min="1"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Designation">
              <Input value={designation} onChange={(e) => setDesignation(e.target.value)} />
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
            </Field>
          </div>
          <Field label="Address">
            <Input value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
          <EmployeeDocPicker docs={docs} onChange={setDocs} />
        </form>
      </FormSheet>
    </div>
  );
}
