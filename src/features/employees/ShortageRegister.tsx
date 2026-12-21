"use client";

import * as React from "react";
import { Download, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { formatDate, formatINR } from "@/lib/format";
import { buildShortageRegister, shortageRegisterCsv } from "@/lib/domain/shortage";
import { Card, CardHead, Field, Input, NativeSelect, Pill, Stat } from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Month-by-day balance shortage book for all staff, like the paper register. */
export function ShortageRegister() {
  const s = useApp();
  const [month, setMonth] = React.useState(TODAY.slice(0, 7));
  const [query, setQuery] = React.useState("");
  const [role, setRole] = React.useState("CA");
  const [onlyWithShortage, setOnlyWithShortage] = React.useState(false);
  const [cell, setCell] = React.useState<{ employeeId: string; date: string } | null>(null);
  const [addOpen, setAddOpen] = React.useState(false);
  const [form, setForm] = React.useState({ employeeId: "", date: TODAY, amount: "", note: "" });

  const staff = s.employees.filter(
    (e) =>
      (role === "All" || e.role === role) &&
      `${e.name} ${e.empId}`.toLowerCase().includes(query.toLowerCase()),
  );
  const reg = buildShortageRegister(s.shortages, staff, month);
  const rows = onlyWithShortage ? reg.rows.filter((r) => r.total !== 0) : reg.rows;
  const todayDay = month === TODAY.slice(0, 7) ? Number(TODAY.slice(8, 10)) : -1;
  const worst = [...reg.rows].sort((a, b) => b.total - a.total)[0];
  const cellEntries = cell
    ? s.shortages.filter((e) => e.employeeId === cell.employeeId && e.date === cell.date)
    : [];
  const activeStaff = s.employees.filter((e) => e.status !== "inactive");

  const openAdd = (employeeId = "", date = TODAY) => {
    setForm({ employeeId: employeeId || activeStaff[0]?.id || "", date, amount: "", note: "" });
    setAddOpen(true);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!form.employeeId || !form.date || !Number.isFinite(amount) || amount === 0) {
      toast.error("Choose an employee, a date and a non-zero amount.");
      return;
    }
    s.addShortage({
      employeeId: form.employeeId,
      date: form.date,
      amount,
      source: "manual",
      note: form.note.trim(),
    });
    toast.success(
      amount > 0
        ? `${formatINR(amount)} shortage recorded and added to salary deductions`
        : `${formatINR(-amount)} excess recorded`,
    );
    setAddOpen(false);
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Month Shortage" value={formatINR(reg.grand)} tone="danger" sub={month} />
        <Stat
          label="Staff with Shortage"
          value={reg.rows.filter((r) => r.total > 0).length}
          sub={`of ${reg.rows.length} listed`}
          tone="warning"
        />
        <Stat
          label="Entries this Month"
          value={s.shortages.filter((e) => e.date.startsWith(month)).length}
          tone="primary"
        />
        <Stat
          label="Highest"
          value={worst && worst.total > 0 ? formatINR(worst.total) : "—"}
          sub={worst && worst.total > 0 ? worst.employee.name : "No shortage"}
          tone="accent"
        />
      </div>

      <Card>
        <CardHead
          title="Balance Shortage Register"
          subtitle="Date-wise shortage per employee · tap a cell to see or add entries"
          action={
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  downloadCsv(
                    `balance-shortage-${month}.csv`,
                    shortageRegisterCsv({ ...reg, rows }),
                  );
                  toast.success("Shortage register downloaded");
                }}
              >
                <Download className="size-4" /> CSV
              </Button>
              <Button size="sm" onClick={() => openAdd()}>
                <Plus className="size-4" /> Add Shortage
              </Button>
            </div>
          }
        />
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row sm:items-center">
          <input
            type="month"
            aria-label="Month"
            value={month}
            max={TODAY.slice(0, 7)}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
            className="h-10 rounded-lg border border-input bg-card px-3 text-sm shadow-sm"
          />
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search name or ID…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <NativeSelect className="sm:w-40" value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="All">All roles</option>
            <option>CA</option>
            <option>Cashier</option>
            <option>Manager</option>
            <option>Supervisor</option>
            <option>Other</option>
          </NativeSelect>
          <label className="flex items-center gap-2 whitespace-nowrap text-xs text-muted-foreground">
            <input
              type="checkbox"
              checked={onlyWithShortage}
              onChange={(e) => setOnlyWithShortage(e.target.checked)}
            />
            Only with entries
          </label>
        </div>

        <div className="max-h-[70vh] overflow-auto">
          <table className="w-max min-w-full border-collapse text-xs">
            <thead className="sticky top-0 z-20 bg-muted">
              <tr>
                <th className="sticky left-0 z-30 min-w-40 border-b border-r bg-muted px-3 py-2 text-left font-semibold">
                  Name
                </th>
                {Array.from({ length: reg.days }, (_, i) => (
                  <th
                    key={i}
                    className={cn(
                      "num w-12 min-w-12 border-b border-r px-1 py-2 text-center font-semibold",
                      i + 1 === todayDay && "bg-primary-soft text-primary",
                    )}
                  >
                    {i + 1}
                  </th>
                ))}
                <th className="sticky right-0 z-30 min-w-20 border-b border-l bg-muted px-2 py-2 text-right font-semibold">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.employee.id} className="hover:bg-muted/40">
                  <td className="sticky left-0 z-10 border-b border-r bg-card px-3 py-1.5">
                    <div className="font-medium">{r.employee.name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {r.employee.empId}
                      {r.employee.status === "inactive" && " · inactive"}
                    </div>
                  </td>
                  {r.cells.map((v, i) => {
                    const date = `${month}-${String(i + 1).padStart(2, "0")}`;
                    return (
                      <td
                        key={i}
                        className={cn(
                          "num cursor-pointer border-b border-r px-1 py-1.5 text-center hover:bg-primary-soft/50",
                          v > 0 && "font-semibold text-danger",
                          v < 0 && "font-semibold text-success",
                          i + 1 === todayDay && "bg-primary-soft/30",
                        )}
                        title={`${r.employee.name} · ${formatDate(date)}`}
                        onClick={() => setCell({ employeeId: r.employee.id, date })}
                      >
                        {v ? (
                          Math.round(v).toLocaleString("en-IN")
                        ) : (
                          <span className="text-muted-foreground/40">–</span>
                        )}
                      </td>
                    );
                  })}
                  <td
                    className={cn(
                      "num sticky right-0 z-10 border-b border-l bg-card px-2 py-1.5 text-right font-bold",
                      r.total > 0 ? "text-danger" : "text-muted-foreground",
                    )}
                  >
                    {r.total ? formatINR(r.total) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 z-20 bg-muted">
              <tr>
                <td className="sticky left-0 z-30 border-r bg-muted px-3 py-2 font-semibold">
                  Day total
                </td>
                {reg.dayTotals.map((v, i) => (
                  <td key={i} className="num border-r px-1 py-2 text-center font-semibold">
                    {v ? Math.round(v).toLocaleString("en-IN") : ""}
                  </td>
                ))}
                <td className="num sticky right-0 z-30 border-l bg-muted px-2 py-2 text-right font-bold text-danger">
                  {formatINR(reg.grand)}
                </td>
              </tr>
            </tfoot>
          </table>
          {!rows.length && (
            <div className="p-6 text-center text-sm text-muted-foreground">
              No staff match these filters.
            </div>
          )}
        </div>
      </Card>

      {/* Entries for one cell */}
      <FormSheet
        open={cell !== null}
        onOpenChange={(o) => !o && setCell(null)}
        title={cell ? (s.employees.find((e) => e.id === cell.employeeId)?.name ?? "Employee") : ""}
        description={cell ? `Balance shortage · ${formatDate(cell.date)}` : undefined}
        footer={
          <Button
            className="flex-1"
            onClick={() => {
              if (!cell) return;
              const c = cell;
              setCell(null);
              openAdd(c.employeeId, c.date);
            }}
          >
            <Plus className="size-4" /> Add entry for this day
          </Button>
        }
      >
        {cellEntries.length ? (
          <div className="divide-y rounded-lg border">
            {cellEntries.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between gap-2 px-3 py-2.5 text-sm"
              >
                <div>
                  <div
                    className={cn(
                      "num font-semibold",
                      e.amount > 0 ? "text-danger" : "text-success",
                    )}
                  >
                    {e.amount > 0 ? "Shortage" : "Excess"} {formatINR(Math.abs(e.amount))}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    <Pill tone={e.source === "settlement" ? "primary" : "muted"}>
                      {e.source === "settlement" ? "Account closing" : "Manual"}
                    </Pill>{" "}
                    {e.note}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete entry"
                  onClick={() => {
                    s.removeShortage(e.id);
                    toast.success("Entry deleted");
                  }}
                >
                  <Trash2 className="size-4 text-danger" />
                </Button>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No shortage recorded on this day.</p>
        )}
      </FormSheet>

      {/* Add entry */}
      <FormSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Add Balance Shortage"
        description="A shortage is added to the employee's salary deductions for the month."
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="shortage-form" className="flex-1">
              Save
            </Button>
          </>
        }
      >
        <form id="shortage-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Employee" required>
            <NativeSelect
              value={form.employeeId}
              onChange={(e) => setForm((f) => ({ ...f, employeeId: e.target.value }))}
            >
              {activeStaff.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} ({e.empId})
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" required>
              <Input
                type="date"
                max={TODAY}
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              />
            </Field>
            <Field label="Amount (₹)" required hint="Use a minus sign for excess cash">
              <Input
                type="number"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Note">
            <Input
              placeholder="e.g. Shift 2 closing, Pump 3"
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
