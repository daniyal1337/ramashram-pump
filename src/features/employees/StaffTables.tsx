"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { MoreVertical, Search, Shirt, UserCheck, UserRound, UserX } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { netSalary } from "@/lib/domain/calc";
import { shortageTotal, uniformTotals } from "@/lib/domain/shortage";
import { formatDate, formatINR } from "@/lib/format";
import { TODAY } from "@/data/mock";
import {
  Avatar,
  Card,
  CardHead,
  DataTable,
  Input,
  NativeSelect,
  Pill,
} from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { UniformSheet } from "@/features/employees/UniformSheet";
import type { Employee } from "@/data/types";

const net = (e: Employee) =>
  netSalary({
    monthly: e.monthlySalary,
    daysInMonth: 30,
    daysPresent: e.daysPresent,
    incentives: e.incentives,
    bonus: e.bonus,
    advance: e.advance,
    deductions: e.deductions,
  });

const Dash = () => <span className="text-muted-foreground">—</span>;

/** Active staff table, then inactive staff below it; actions sit in a ⋮ menu per row. */
export function StaffTables() {
  const s = useApp();
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [role, setRole] = React.useState("All");
  const [uniformFor, setUniformFor] = React.useState<Employee | null>(null);
  const month = TODAY.slice(0, 7);

  const match = (e: Employee) =>
    (role === "All" || e.role === role) &&
    `${e.name} ${e.empId} ${e.phone}`.toLowerCase().includes(query.toLowerCase());
  const active = s.employees.filter((e) => e.status !== "inactive" && match(e));
  const inactive = s.employees.filter((e) => e.status === "inactive" && match(e));

  const setInactive = (e: Employee, makeInactive: boolean) => {
    if (!makeInactive) {
      s.updateEmployee(e.id, { status: "active" });
      toast.success(`${e.name} is active again`);
      return;
    }
    if (
      !window.confirm(
        `Mark ${e.name} as inactive? They will be hidden from assignments and payroll.`,
      )
    )
      return;
    s.updateEmployee(e.id, { status: "inactive" });
    toast.success(`${e.name} moved to inactive staff`);
  };

  const menu = (e: Employee) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          size="sm"
          variant="ghost"
          className="size-8 p-0"
          aria-label={`Actions for ${e.name}`}
          onClick={(ev) => ev.stopPropagation()}
        >
          <MoreVertical className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem onClick={() => router.push(`/employees/${e.id}`)}>
          <UserRound className="size-4" /> View profile
        </DropdownMenuItem>
        {e.status !== "inactive" ? (
          <>
            <DropdownMenuItem onClick={() => setUniformFor(e)}>
              <Shirt className="size-4" /> Add uniform
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-danger" onClick={() => setInactive(e, true)}>
              <UserX className="size-4" /> Make inactive
            </DropdownMenuItem>
          </>
        ) : (
          <DropdownMenuItem className="text-success" onClick={() => setInactive(e, false)}>
            <UserCheck className="size-4" /> Reactivate
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );

  const nameCell = (e: Employee) => (
    <Link href={`/employees/${e.id}`} className="flex min-w-0 items-center gap-2.5">
      <Avatar name={e.name} size="sm" />
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 truncate font-medium">
          {e.name}
          {e.status === "on-leave" && <Pill tone="warning">On leave</Pill>}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {e.empId} · {e.designation}
        </span>
      </span>
    </Link>
  );

  return (
    <div className="space-y-4">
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
        <CardHead
          title="Active Staff"
          subtitle={`${active.length} people`}
          className="border-b-0 pb-0"
        />
        <DataTable
          rows={active}
          rowKey={(e) => e.id}
          empty={<div className="p-5 text-sm text-muted-foreground">No active staff match.</div>}
          cols={[
            { key: "name", head: "Employee", cell: nameCell, className: "w-[30%] max-w-0" },
            {
              key: "att",
              head: "Attendance",
              align: "center",
              cell: (e) => (
                <span className="num">
                  {e.daysPresent}
                  <span className="text-muted-foreground">/30</span>
                </span>
              ),
            },
            {
              key: "docs",
              head: "Docs",
              align: "center",
              cell: (e) => {
                const ok = e.documents.filter((d) => d.status === "verified").length;
                return (
                  <span
                    className={
                      ok === e.documents.length ? "text-success" : "text-warning-foreground"
                    }
                  >
                    {ok}/{e.documents.length}
                  </span>
                );
              },
            },
            {
              key: "short",
              head: "Shortage",
              align: "right",
              cell: (e) => {
                const v = shortageTotal(s.shortages, e.id, month);
                return v > 0 ? <b className="num text-danger">{formatINR(v)}</b> : <Dash />;
              },
            },
            {
              key: "uni",
              head: "Uniform",
              align: "right",
              cell: (e) => {
                const u = uniformTotals(e.uniforms);
                return u.count ? (
                  <span
                    className="num"
                    title={`${formatINR(u.paid)} paid · ${formatINR(u.deducted)} deducted`}
                  >
                    {formatINR(u.total)}
                  </span>
                ) : (
                  <Dash />
                );
              },
            },
            {
              key: "gross",
              head: "Gross",
              align: "right",
              cell: (e) => (
                <span className="num text-muted-foreground">{formatINR(e.monthlySalary)}</span>
              ),
            },
            {
              key: "net",
              head: "Net payable",
              align: "right",
              cell: (e) => <b className="num">{formatINR(net(e))}</b>,
            },
            { key: "menu", head: "", align: "right", cell: menu, className: "w-10" },
          ]}
          mobile={(e) => (
            <div className="flex items-center justify-between gap-3">
              {nameCell(e)}
              <div className="flex items-center gap-1">
                <div className="text-right">
                  <div className="num text-sm font-semibold">{formatINR(net(e))}</div>
                  {shortageTotal(s.shortages, e.id, month) > 0 && (
                    <div className="num text-xs text-danger">
                      −{formatINR(shortageTotal(s.shortages, e.id, month))} short
                    </div>
                  )}
                </div>
                {menu(e)}
              </div>
            </div>
          )}
        />
      </Card>

      {inactive.length > 0 && (
        <Card>
          <CardHead
            title="Inactive Staff"
            subtitle={`${inactive.length} people · not in assignments or payroll`}
          />
          <DataTable
            rows={inactive}
            rowKey={(e) => e.id}
            cols={[
              { key: "name", head: "Employee", cell: nameCell, className: "w-[30%] max-w-0" },
              { key: "phone", head: "Phone", cell: (e) => <span className="num">{e.phone}</span> },
              { key: "joined", head: "Joined", cell: (e) => formatDate(e.joined) },
              {
                key: "short",
                head: "Shortage (all time)",
                align: "right",
                cell: (e) => {
                  const v = shortageTotal(s.shortages, e.id);
                  return v > 0 ? <b className="num text-danger">{formatINR(v)}</b> : <Dash />;
                },
              },
              { key: "menu", head: "", align: "right", cell: menu, className: "w-10" },
            ]}
            mobile={(e) => (
              <div className="flex items-center justify-between gap-3 opacity-80">
                {nameCell(e)}
                {menu(e)}
              </div>
            )}
          />
        </Card>
      )}

      <UniformSheet
        employee={uniformFor}
        open={uniformFor !== null}
        onOpenChange={(o) => !o && setUniformFor(null)}
      />
    </div>
  );
}
