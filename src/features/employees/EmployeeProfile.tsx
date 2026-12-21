"use client";

import * as React from "react";
import {
  BadgeCheck,
  Banknote,
  CalendarCheck,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Fuel,
  Phone,
  Upload,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { caAccount } from "@/lib/domain/selectors";
import { netSalary } from "@/lib/domain/calc";
import { TODAY } from "@/data/mock";
import { formatClock, formatDate, formatINR, formatL } from "@/lib/format";
import {
  Avatar,
  Card,
  CardHead,
  Field,
  Input,
  KV,
  NativeSelect,
  Pill,
  Stat,
} from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { formatBytes, isAllowedDocFile, isPdfFile } from "@/features/employees/EmployeeDocPicker";
import { Button } from "@/components/ui/button";
import { EmployeeLedgers } from "@/features/employees/EmployeeLedgers";
import type { DocStatus, EmpDocument, Employee } from "@/data/types";

export function EmployeeProfile({ employee }: { employee: Employee }) {
  const s = useApp();
  const [payOpen, setPayOpen] = React.useState(false);
  const [amount, setAmount] = React.useState("");
  const [method, setMethod] = React.useState("Bank Transfer");
  const [previewDoc, setPreviewDoc] = React.useState<EmpDocument | null>(null);
  const account = employee.role === "CA" ? caAccount(s, employee.id) : null;
  const salary = netSalary({
    monthly: employee.monthlySalary,
    daysInMonth: 30,
    daysPresent: employee.daysPresent,
    incentives: employee.incentives,
    bonus: employee.bonus,
    advance: employee.advance,
    deductions: employee.deductions,
  });
  const assignments = s.assignments
    .filter((a) => a.caId === employee.id)
    .sort((a, b) => a.shift - b.shift || a.pump - b.pump);
  const canManage = s.role === "owner";

  const openPay = () => {
    setAmount(String(Math.max(0, salary)));
    setPayOpen(true);
  };

  const pay = (e: React.FormEvent) => {
    e.preventDefault();
    const value = Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter a valid salary amount.");
      return;
    }
    s.paySalary(employee.id, value, method);
    toast.success(`${formatINR(value)} salary recorded for ${employee.name}`);
    setPayOpen(false);
  };

  const verifyDoc = (index: number) => {
    const documents = employee.documents.map((d, i) =>
      i === index ? { ...d, status: "verified" as DocStatus, uploadedOn: TODAY } : d,
    );
    s.updateEmployee(employee.id, { documents });
    toast.success("Document marked as verified");
  };

  const uploadDocFile = (index: number, file: File | undefined) => {
    if (!file) return;
    if (!isAllowedDocFile(file)) {
      toast.error("Only PDF or image files (JPG, PNG, WEBP) are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("File must be 5 MB or smaller.");
      return;
    }
    const fileUrl = URL.createObjectURL(file);
    const documents = employee.documents.map((d, i) =>
      i === index
        ? {
            ...d,
            status: (d.status === "verified" ? "verified" : "pending") as DocStatus,
            uploadedOn: TODAY,
            fileName: file.name,
            fileType: file.type,
            fileSize: file.size,
            fileUrl,
          }
        : d,
    );
    s.updateEmployee(employee.id, { documents });
    toast.success(`${employee.documents[index]?.name ?? "Document"} uploaded`);
  };

  return (
    <div className="space-y-5">
      <Card className="p-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={employee.name} size="xl" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold">{employee.name}</h2>
                <Pill
                  tone={
                    employee.status === "active"
                      ? "success"
                      : employee.status === "inactive"
                        ? "muted"
                        : "warning"
                  }
                  dot
                >
                  {employee.status}
                </Pill>
              </div>
              <div className="mt-1 text-sm text-muted-foreground">
                {employee.designation} · {employee.empId}
              </div>
              <a
                href={`tel:${employee.phone}`}
                className="flex items-center gap-1.5 py-1 text-xs text-muted-foreground"
              >
                <Phone className="size-3" />
                {employee.phone}
              </a>
            </div>
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              {employee.status !== "inactive" && (
                <Button
                  variant="outline"
                  onClick={() => {
                    const next = employee.status === "active" ? "on-leave" : "active";
                    s.updateEmployee(employee.id, { status: next });
                    toast.success(`Status changed to ${next}`);
                  }}
                >
                  {employee.status === "active" ? "Mark on leave" : "Mark active"}
                </Button>
              )}
              <Button
                variant="outline"
                className={employee.status === "inactive" ? "text-success" : "text-danger"}
                onClick={() => {
                  if (employee.status === "inactive") {
                    s.updateEmployee(employee.id, { status: "active" });
                    toast.success(`${employee.name} is active again`);
                    return;
                  }
                  if (
                    !window.confirm(
                      `Mark ${employee.name} as inactive? They will be hidden from assignments and payroll.`,
                    )
                  )
                    return;
                  s.updateEmployee(employee.id, { status: "inactive" });
                  toast.success(`${employee.name} marked inactive`);
                }}
              >
                {employee.status === "inactive" ? "Reactivate" : "Make inactive"}
              </Button>
              <Button onClick={openPay}>
                <Banknote className="size-4" /> Pay Salary
              </Button>
            </div>
          )}
        </div>
        <div className="mt-4 grid gap-2 border-t pt-3 text-xs text-muted-foreground sm:grid-cols-3">
          <span>Joined {formatDate(employee.joined)}</span>
          <span>{employee.address}</span>
          <span>
            {employee.daysPresent} days present · {employee.leaves} leaves
          </span>
          {employee.reference && <span>Reference: {employee.reference}</span>}
        </div>
      </Card>
      {account && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Sales Today"
            value={formatINR(account.sale)}
            sub={formatL(account.litres)}
            icon={Fuel}
            tone="primary"
          />
          <Stat
            label="Cash Expected"
            value={formatINR(account.cash)}
            icon={WalletCards}
            tone="accent"
          />
          <Stat
            label="Cash Deposited"
            value={formatINR(account.deposited)}
            sub={`${formatINR(account.pendingDeposits)} awaiting approval`}
            icon={Banknote}
            tone="success"
          />
          <Stat
            label="Balance Pending"
            value={formatINR(account.balance)}
            tone={Math.round(account.balance) > 0 ? "warning" : "success"}
          />
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead
            title="Salary & Attendance"
            subtitle={`${TODAY.slice(0, 7)} · calculated on 30-day month`}
          />
          <div className="px-4 py-2">
            <KV label="Monthly Gross Salary" value={formatINR(employee.monthlySalary)} />
            <KV
              label={`Attendance (${employee.daysPresent}/30 days)`}
              value={formatINR((employee.monthlySalary / 30) * employee.daysPresent)}
            />
            <KV
              label="Incentives + Bonus"
              value={`+${formatINR(employee.incentives + employee.bonus)}`}
            />
            <KV
              label="Advance + Deductions"
              value={`−${formatINR(employee.advance + employee.deductions)}`}
            />
            <KV label="Net Salary Payable" value={formatINR(salary)} strong />
          </div>
          <div className="border-t px-4 py-3">
            <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold">
              <CalendarCheck className="size-4 text-primary" />
              Recent salary payments
            </div>
            {employee.salaryHistory
              .slice()
              .reverse()
              .map((p) => (
                <div
                  key={`${p.month}-${p.paidOn}`}
                  className="flex justify-between border-t py-2 text-xs first:border-0"
                >
                  <span>
                    {p.month} · {p.method}
                  </span>
                  <span className="num font-medium">
                    {formatINR(p.amount)} · {formatDate(p.paidOn)}
                  </span>
                </div>
              ))}
          </div>
        </Card>
        <Card>
          <CardHead
            title="Documents & Verification"
            subtitle={`${employee.documents.filter((d) => d.status === "verified").length}/${employee.documents.length} verified · PDF & image uploads`}
          />
          <div className="divide-y">
            {employee.documents.map((d, i) => {
              const pdf = isPdfFile(d.fileType, d.fileName);
              return (
                <div
                  key={d.name}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {d.fileUrl && !pdf ? (
                      <img
                        src={d.fileUrl}
                        alt={d.name}
                        className="size-9 shrink-0 rounded border object-cover"
                      />
                    ) : d.fileUrl ? (
                      <FileText className="size-4 shrink-0 text-primary" />
                    ) : (
                      <FileCheck2
                        className={`size-4 shrink-0 ${d.status === "verified" ? "text-success" : "text-muted-foreground"}`}
                      />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-medium">
                        <span>{d.name}</span>
                        {d.fileName && (
                          <Pill tone={pdf ? "primary" : "accent"}>{pdf ? "PDF" : "Image"}</Pill>
                        )}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        {d.fileName
                          ? `${d.fileName}${d.fileSize ? ` · ${formatBytes(d.fileSize)}` : ""}`
                          : d.uploadedOn
                            ? `Uploaded ${formatDate(d.uploadedOn)}`
                            : "No document uploaded"}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Pill
                      tone={
                        d.status === "verified"
                          ? "success"
                          : d.status === "pending"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {d.status}
                    </Pill>
                    {d.fileUrl && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`View ${d.name}`}
                        onClick={() =>
                          pdf
                            ? window.open(d.fileUrl, "_blank", "noopener,noreferrer")
                            : setPreviewDoc(d)
                        }
                      >
                        <Eye className="size-3.5" />
                      </Button>
                    )}
                    {d.fileUrl && (
                      <a
                        href={d.fileUrl}
                        download={d.fileName ?? d.name}
                        className="inline-flex h-8 items-center rounded-md px-2 text-xs text-muted-foreground hover:bg-muted"
                        aria-label={`Download ${d.name}`}
                      >
                        <Download className="size-3.5" />
                      </a>
                    )}
                    {canManage && (
                      <label className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-md border px-2 text-xs font-medium hover:bg-muted">
                        <Upload className="size-3.5" />
                        <span>{d.fileUrl ? "Replace" : "Upload"}</span>
                        <input
                          type="file"
                          accept="application/pdf,image/*"
                          className="sr-only"
                          onChange={(e) => {
                            uploadDocFile(i, e.target.files?.[0]);
                            e.target.value = "";
                          }}
                        />
                      </label>
                    )}
                    {canManage && d.status !== "verified" && (
                      <Button size="sm" variant="outline" onClick={() => verifyDoc(i)}>
                        <BadgeCheck className="size-3.5" />
                        Verify
                      </Button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>
      </div>
      <EmployeeLedgers employee={employee} canManage={canManage} />
      {employee.role === "CA" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHead title="Pump Assignments" subtitle="Front/back nozzle pairs by shift" />
            <div className="divide-y">
              {assignments.length ? (
                assignments.map((a) => (
                  <div key={a.id} className="flex items-center justify-between px-4 py-3 text-sm">
                    <span>
                      <b>Shift {a.shift}</b> · Pump {a.pump} · {a.side} nozzles
                    </span>
                    <span className="num text-xs text-muted-foreground">
                      {formatClock(a.start)}–{formatClock(a.end)}
                    </span>
                  </div>
                ))
              ) : (
                <div className="p-5 text-sm text-muted-foreground">No pump assignment today.</div>
              )}
            </div>
          </Card>
          <Card>
            <CardHead title="Last 10 Shift Variances" subtitle="Cash excess (+) or shortage (−)" />
            <div className="flex h-36 items-end gap-2 px-4 pb-4 pt-6">
              {employee.shortageHistory.map((v, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-1">
                  <div
                    className={`w-full rounded-sm ${v < 0 ? "bg-danger" : v > 0 ? "bg-success" : "bg-muted"}`}
                    style={{ height: `${Math.max(4, Math.min(70, Math.abs(v) / 8))}px` }}
                    title={`${v >= 0 ? "+" : ""}${formatINR(v)}`}
                  />
                  <span className="text-[9px] text-muted-foreground">{i + 1}</span>
                </div>
              ))}
            </div>
            <div className="border-t px-4 py-3 text-xs text-muted-foreground">
              Total variance:{" "}
              <b
                className={
                  employee.shortageHistory.reduce((a, v) => a + v, 0) < 0
                    ? "text-danger"
                    : "text-success"
                }
              >
                {formatINR(employee.shortageHistory.reduce((a, v) => a + v, 0))}
              </b>
            </div>
          </Card>
        </div>
      )}
      <FormSheet
        open={payOpen}
        onOpenChange={setPayOpen}
        title="Record Salary Payment"
        description={`${employee.name} · ${TODAY.slice(0, 7)}`}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setPayOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="salary-form" className="flex-1">
              Confirm Payment
            </Button>
          </>
        }
      >
        <form id="salary-form" onSubmit={pay} className="space-y-4">
          <div className="rounded-lg bg-primary-soft p-3">
            <KV label="Calculated net payable" value={formatINR(salary)} strong />
          </div>
          <Field label="Amount Paid (₹)">
            <Input
              type="number"
              min="1"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </Field>
          <Field label="Payment Method">
            <NativeSelect value={method} onChange={(e) => setMethod(e.target.value)}>
              <option>Bank Transfer</option>
              <option>UPI</option>
              <option>Cash</option>
              <option>Cheque</option>
            </NativeSelect>
          </Field>
          <p className="flex gap-2 rounded-lg bg-muted p-3 text-xs text-muted-foreground">
            <Upload className="size-4 shrink-0" />
            Salary history is updated and any advance is cleared after payment.
          </p>
        </form>
      </FormSheet>
      {previewDoc?.fileUrl && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-foreground/60 p-4"
          onClick={() => setPreviewDoc(null)}
        >
          <div
            className="max-w-xl rounded-xl border bg-card p-3 shadow-raised"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
              <span>
                {previewDoc.name} · {previewDoc.fileName}
              </span>
              <div className="flex gap-2">
                <a
                  href={previewDoc.fileUrl}
                  download={previewDoc.fileName ?? previewDoc.name}
                  className="inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium hover:bg-muted"
                >
                  <Download className="size-3.5" />
                  Download
                </a>
                <Button size="sm" variant="outline" onClick={() => setPreviewDoc(null)}>
                  Close
                </Button>
              </div>
            </div>
            <img
              src={previewDoc.fileUrl}
              alt={previewDoc.name}
              className="max-h-[75vh] w-full rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
