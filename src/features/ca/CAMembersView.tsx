"use client";

import * as React from "react";
import Link from "next/link";
import { Banknote, Search, UserCheck, UsersRound, Wallet } from "lucide-react";
import { useApp } from "@/store/app-store";
import { caAccount, casToday } from "@/lib/domain/selectors";
import { formatINR, formatL } from "@/lib/format";
import { Avatar, Card, DataTable, Input, PageHeader, Pill, Stat } from "@/components/shared/kit";

export function CAMembersView() {
  const s = useApp();
  const [query, setQuery] = React.useState("");
  const cas = s.employees.filter(
    (e) =>
      e.role === "CA" &&
      e.status !== "inactive" &&
      `${e.name} ${e.empId} ${e.phone}`.toLowerCase().includes(query.toLowerCase()),
  );
  const active = casToday(s);
  const accounts = active.map((id) => caAccount(s, id));
  return (
    <div className="space-y-5">
      <PageHeader
        title="CA Members"
        subtitle={`${s.employees.filter((e) => e.role === "CA" && e.status !== "inactive").length} customer attendants · assignments and daily accountability`}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total CAs"
          value={s.employees.filter((e) => e.role === "CA" && e.status !== "inactive").length}
          icon={UsersRound}
          tone="primary"
        />
        <Stat
          label="Assigned Today"
          value={active.length}
          sub={`${s.assignments.length} pump-side assignments`}
          icon={UserCheck}
          tone="success"
        />
        <Stat
          label="Shift Sales"
          value={formatINR(accounts.reduce((a, x) => a + x.sale, 0))}
          sub={formatL(accounts.reduce((a, x) => a + x.litres, 0))}
          tone="accent"
        />
        <Stat
          label="Cash Balance Pending"
          value={formatINR(
            accounts.filter((a) => a.balance > 0).reduce((a, x) => a + x.balance, 0),
          )}
          icon={Wallet}
          tone="warning"
        />
      </div>
      <Card>
        <div className="border-b p-3">
          <div className="relative">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search CA by name, employee ID or phone…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>
        <DataTable
          rows={cas}
          rowKey={(e) => e.id}
          cols={[
            {
              key: "ca",
              head: "Customer Attendant",
              cell: (e) => (
                <Link href={`/ca/${e.id}`} className="flex items-center gap-2.5">
                  <Avatar name={e.name} size="sm" />
                  <span>
                    <span className="block font-medium">{e.name}</span>
                    <span className="block text-xs text-muted-foreground">{e.empId}</span>
                  </span>
                </Link>
              ),
            },
            {
              key: "status",
              head: "Status",
              cell: (e) => (
                <Pill tone={e.status === "active" ? "success" : "warning"} dot>
                  {e.status === "on-leave" ? "On leave" : e.status}
                </Pill>
              ),
            },
            {
              key: "duty",
              head: "Today's duty",
              cell: (e) => {
                const a = s.assignments.filter((x) => x.caId === e.id);
                return a.length
                  ? a.map((x) => `S${x.shift} P${x.pump} ${x.side}`).join(" · ")
                  : "Not assigned";
              },
            },
            {
              key: "sale",
              head: "Sale",
              align: "right",
              cell: (e) => formatINR(caAccount(s, e.id).sale),
            },
            {
              key: "cash",
              head: "Cash expected",
              align: "right",
              cell: (e) => formatINR(caAccount(s, e.id).cash),
            },
            {
              key: "balance",
              head: "Balance",
              align: "right",
              cell: (e) => {
                const b = caAccount(s, e.id).balance;
                return (
                  <span
                    className={
                      b > 0 ? "font-semibold text-warning-foreground" : "font-semibold text-success"
                    }
                  >
                    {formatINR(b)}
                  </span>
                );
              },
            },
          ]}
          mobile={(e) => {
            const a = caAccount(s, e.id);
            return (
              <Link href={`/ca/${e.id}`} className="block">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Avatar name={e.name} size="sm" />
                    <div>
                      <div className="text-sm font-semibold">{e.name}</div>
                      <div className="text-xs text-muted-foreground">{e.empId}</div>
                    </div>
                  </div>
                  <Pill tone={Math.round(a.balance) > 0 ? "warning" : "success"}>
                    {Math.round(a.balance) > 0
                      ? `${formatINR(a.balance)} due`
                      : Math.round(a.balance) < 0
                        ? `${formatINR(-a.balance)} excess`
                        : "Settled"}
                  </Pill>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                  <span className="flex items-center gap-1 text-muted-foreground">
                    <Banknote className="size-3.5" />
                    Sale {formatINR(a.sale)}
                  </span>
                  <span className="text-right text-muted-foreground">
                    {s.assignments.filter((x) => x.caId === e.id).length} assignments
                  </span>
                </div>
              </Link>
            );
          }}
        />
      </Card>
    </div>
  );
}
