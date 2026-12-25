"use client";

import * as React from "react";
import { AlertTriangle, Plus, UserRoundCheck, Users, Wallet } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { netSalary } from "@/lib/domain/calc";
import { formatINR } from "@/lib/format";
import { Field, Input, NativeSelect, PageHeader, Segmented, Stat } from "@/components/shared/kit";
import { ShortageRegister } from "@/features/employees/ShortageRegister";
import { StaffTables } from "@/features/employees/StaffTables";
import { FormSheet } from "@/components/shared/FormSheet";
import {
  EmployeeDocPicker,
  initialDraftDoc,
  toEmpDocument,
  type DraftDoc,
} from "@/features/employees/EmployeeDocPicker";
import { TODAY } from "@/data/mock";
import { Button } from "@/components/ui/button";
import type { EmployeeRole } from "@/data/types";

export function EmployeesView() {
  const s = useApp();
  const [tab, setTab] = React.useState<"staff" | "shortage">("staff");
  const month = TODAY.slice(0, 7);
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [empRole, setEmpRole] = React.useState<EmployeeRole>("CA");
  const [designation, setDesignation] = React.useState("Customer Attendant");
  const [phone, setPhone] = React.useState("");
  const [salary, setSalary] = React.useState("15000");
  const [address, setAddress] = React.useState("");
  const [reference, setReference] = React.useState("");
  const [doc, setDoc] = React.useState<DraftDoc>(() => initialDraftDoc());
  // Show field errors only after the first submit attempt.
  const [triedSubmit, setTriedSubmit] = React.useState(false);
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
  const monthShortage = s.shortages
    .filter((x) => x.date.startsWith(month))
    .reduce((a, x) => a + x.amount, 0);
  const inactiveCount = s.employees.filter((e) => e.status === "inactive").length;

  const resetForm = () => {
    setName("");
    setPhone("");
    setAddress("");
    setReference("");
    setSalary("15000");
    setEmpRole("CA");
    setDesignation("Customer Attendant");
    setDoc(initialDraftDoc());
    setTriedSubmit(false);
  };
  const errors = {
    name: name.trim() ? null : "Enter the full name.",
    salary: Number(salary) > 0 ? null : "Enter a salary above ₹0.",
    designation: designation.trim() ? null : "Enter the designation.",
    phone: /^[6-9]\d{9}$/.test(phone.replace(/\s+/g, ""))
      ? null
      : "Enter a valid 10-digit mobile number.",
    address: address.trim() ? null : "Enter the address.",
    reference: reference.trim() ? null : "Enter a reference name and phone.",
    doc: doc.fileUrl ? null : "Upload all documents as one PDF.",
  };
  const show = (err: string | null) => (triedSubmit ? err : null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTriedSubmit(true);
    const firstError = Object.values(errors).find(Boolean);
    if (firstError) {
      toast.error(`Fill all required fields. ${firstError}`);
      return;
    }
    s.addEmployee({
      name: name.trim(),
      role: empRole,
      designation: designation.trim() || empRole,
      phone: phone.replace(/\s+/g, ""),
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
      documents: [toEmpDocument(doc, TODAY)],
      address: address.trim(),
      reference: reference.trim(),
      shortageHistory: Array(10).fill(0),
    });
    toast.success(`${name.trim()} added with documents PDF`);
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
        <Stat
          label="Total Staff"
          value={s.employees.length - inactiveCount}
          sub={inactiveCount ? `${inactiveCount} inactive` : "All active or on leave"}
          icon={Users}
          tone="primary"
        />
        <Stat
          label="Active Today"
          value={s.employees.filter((e) => e.status === "active").length}
          icon={UserRoundCheck}
          tone="success"
        />
        <Stat
          label="Balance Shortage"
          value={formatINR(monthShortage)}
          sub={`${month} · all staff`}
          icon={AlertTriangle}
          tone="danger"
        />
        <Stat
          label="Net Payroll Payable"
          value={formatINR(payroll)}
          sub="Attendance adjusted · advances deducted"
          icon={Wallet}
          tone="warning"
        />
      </div>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "staff", label: "Staff & Salary" },
          { value: "shortage", label: "Balance Shortage Register" },
        ]}
      />
      {tab === "shortage" ? <ShortageRegister /> : <StaffTables />}
      <FormSheet
        wide
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) resetForm();
        }}
        title="Add Employee"
        description="Create a staff record. All fields marked * are required."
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
        <form id="employee-form" onSubmit={submit} noValidate className="space-y-3.5">
          <Field label="Full Name" required error={show(errors.name)}>
            <Input required value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Role" required>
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
            <Field label="Monthly Salary (₹)" required error={show(errors.salary)}>
              <Input
                required
                type="number"
                min="1"
                value={salary}
                onChange={(e) => setSalary(e.target.value)}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Designation" required error={show(errors.designation)}>
              <Input
                required
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
              />
            </Field>
            <Field label="Phone" required error={show(errors.phone)}>
              <Input
                required
                type="tel"
                inputMode="numeric"
                maxLength={10}
                placeholder="10-digit mobile"
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
              />
            </Field>
          </div>
          <Field label="Address" required error={show(errors.address)}>
            <Input required value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
          <Field
            label="Reference"
            required
            error={show(errors.reference)}
            hint="Who referred or vouches for this person (name and phone)"
          >
            <Input
              required
              placeholder="e.g. Ramesh Kumar · 98765 43210"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
            />
          </Field>
          <EmployeeDocPicker doc={doc} onChange={setDoc} invalid={triedSubmit && !!errors.doc} />
        </form>
      </FormSheet>
    </div>
  );
}
