"use client";

import * as React from "react";
import { Receipt, Search } from "lucide-react";
import { useApp } from "@/store/app-store";
import { employeeName } from "@/lib/domain/selectors";
import { formatDate, formatINR, formatTime } from "@/lib/format";
import type { CashDeposit, ShiftId } from "@/data/types";
import {
  Card,
  CardHead,
  DataTable,
  Empty,
  Input,
  NativeSelect,
  Pill,
} from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { CashDropSlipSheet } from "@/features/pumps/CashDropSlip";

/** Every mid-shift cash drop with its unique receipt number; tap one to reopen its slip. */
export function CashDropHistory() {
  const s = useApp();
  const [q, setQ] = React.useState("");
  const [shift, setShift] = React.useState<"all" | ShiftId>("all");
  const [ca, setCa] = React.useState("all");
  const [openId, setOpenId] = React.useState<string | null>(null);

  const drops = s.deposits.filter((d) => d.dropNo);
  const rows = drops
    .filter((d) => {
      if (shift !== "all" && d.shift !== shift) return false;
      if (ca !== "all" && d.caId !== ca) return false;
      const hay = `${d.dropNo} ${employeeName(s, d.caId)} ${d.cashier} ${d.remarks}`.toLowerCase();
      return hay.includes(q.trim().toLowerCase());
    })
    .sort((a, b) => b.time.localeCompare(a.time));
  const total = rows.reduce((a, d) => a + d.amount, 0);
  const cas = [...new Set(drops.map((d) => d.caId))];
  const selected: CashDeposit | null = s.deposits.find((d) => d.id === openId) ?? null;

  return (
    <Card>
      <CardHead
        title="Cash Drop History"
        subtitle={`${rows.length} drop${rows.length === 1 ? "" : "s"} · ${formatINR(total)} · tap a drop to view or reprint its receipt`}
      />
      <div className="grid grid-cols-1 gap-2 border-b p-3 sm:grid-cols-[1fr_10rem_12rem]">
        <div className="relative">
          <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search receipt no. (CD-…), CA or cashier"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <NativeSelect
          value={shift}
          onChange={(e) =>
            setShift(e.target.value === "all" ? "all" : (Number(e.target.value) as ShiftId))
          }
        >
          <option value="all">All shifts</option>
          {s.shifts.map((sh) => (
            <option key={sh.id} value={sh.id}>
              Shift {sh.id}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect value={ca} onChange={(e) => setCa(e.target.value)}>
          <option value="all">All CAs</option>
          {cas.map((id) => (
            <option key={id} value={id}>
              {employeeName(s, id)}
            </option>
          ))}
        </NativeSelect>
      </div>

      {rows.length === 0 ? (
        <Empty
          icon={Receipt}
          title={drops.length ? "No cash drops match" : "No cash drops yet"}
          hint="Use Cash Drop above when a CA hands over cash mid-shift."
        />
      ) : (
        <DataTable
          rows={rows}
          rowKey={(d) => d.id}
          onRow={(d) => setOpenId(d.id)}
          cols={[
            {
              key: "no",
              head: "Receipt No.",
              cell: (d) => (
                <span className="font-mono text-xs font-semibold text-primary">{d.dropNo}</span>
              ),
            },
            {
              key: "time",
              head: "Date / Time",
              cell: (d) => (
                <span className="num text-xs">
                  {formatDate(d.time.slice(0, 10))} · {formatTime(d.time)}
                </span>
              ),
            },
            {
              key: "ca",
              head: "CA",
              cell: (d) => <span className="font-medium">{employeeName(s, d.caId)}</span>,
            },
            {
              key: "sh",
              head: "Shift / Pump",
              cell: (d) => (
                <span className="text-xs">
                  <Pill tone="primary">S{d.shift}</Pill>
                  {d.pump ? ` Pump ${d.pump}${d.side ? ` · ${d.side}` : ""}` : ""}
                </span>
              ),
            },
            { key: "by", head: "Received by", cell: (d) => d.cashier },
            {
              key: "st",
              head: "Status",
              cell: (d) =>
                d.status === "confirmed" ? (
                  <Pill tone="success">Confirmed</Pill>
                ) : (
                  <Pill tone="warning">Pending</Pill>
                ),
            },
            {
              key: "amt",
              head: "Amount",
              align: "right",
              cell: (d) => <b className="num text-success">{formatINR(d.amount)}</b>,
            },
            {
              key: "act",
              head: "",
              align: "right",
              cell: () => (
                <Button size="sm" variant="outline">
                  <Receipt className="size-3.5" /> Slip
                </Button>
              ),
            },
          ]}
          mobile={(d) => (
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-xs font-semibold text-primary">{d.dropNo}</div>
                <div className="mt-0.5 text-sm font-semibold">{employeeName(s, d.caId)}</div>
                <div className="text-xs text-muted-foreground">
                  S{d.shift}
                  {d.pump ? ` · Pump ${d.pump}` : ""} · {formatTime(d.time)} · {d.cashier}
                </div>
              </div>
              <b className="num text-success">{formatINR(d.amount)}</b>
            </div>
          )}
        />
      )}

      <CashDropSlipSheet
        deposit={selected}
        onOpenChange={(o) => {
          if (!o) setOpenId(null);
        }}
      />
    </Card>
  );
}
