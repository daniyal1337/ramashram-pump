"use client";

import * as React from "react";
import { Plus, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { customerBalance } from "@/lib/domain/selectors";
import { formatINR } from "@/lib/format";
import { TODAY } from "@/data/mock";
import { Input, NativeSelect } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { SettlementCreditLine } from "@/data/types";

export interface UdharDraft {
  key: number;
  customerId: string;
  amount: string;
  vehicle: string;
}

let nextKey = 1;
export const newUdharDraft = (customerId = ""): UdharDraft => ({
  key: nextKey++,
  customerId,
  amount: "",
  vehicle: "",
});

const COPY = {
  sale: {
    title: "Udhar Given · Credit Sales",
    sign: "−",
    hint: "Fuel given on credit: who took it and how much",
    add: "Add udhar given",
  },
  recovery: {
    title: "Udhar Received · Credit Recovery",
    sign: "+",
    hint: "Old udhar paid back to this CA: who paid and how much",
    add: "Add udhar received",
  },
} as const;

/**
 * Per-customer udhar lines for the Cashier Account. Customers and balances come
 * from Credit / Udhar, so each line can be matched to that customer's ledger.
 */
export function UdharLines({
  kind,
  drafts,
  onChange,
  closedLines,
}: {
  kind: SettlementCreditLine["kind"];
  drafts: UdharDraft[];
  onChange: React.Dispatch<React.SetStateAction<UdharDraft[]>>;
  closedLines?: SettlementCreditLine[] | undefined;
}) {
  const s = useApp();
  const copy = COPY[kind];
  const [adding, setAdding] = React.useState<number | null>(null);
  const [newName, setNewName] = React.useState("");
  const [newPhone, setNewPhone] = React.useState("");

  const customers = [...s.customers].sort((a, b) => a.name.localeCompare(b.name));
  const nameOf = (id: string) => s.customers.find((c) => c.id === id)?.name ?? id;
  const total = closedLines
    ? closedLines.reduce((a, l) => a + l.amount, 0)
    : drafts.reduce((a, d) => a + (Number(d.amount) > 0 ? Number(d.amount) : 0), 0);

  const update = (key: number, patch: Partial<UdharDraft>) =>
    onChange((p) => p.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  const createCustomer = (key: number) => {
    const name = newName.trim();
    if (!name) {
      toast.error("Enter the customer's name.");
      return;
    }
    const id = s.addCustomer({
      name,
      contactPerson: name,
      phone: newPhone.trim(),
      vehicles: [],
      openingBalance: 0,
      limit: 50000,
      since: TODAY,
      address: "",
    });
    update(key, { customerId: id });
    setAdding(null);
    setNewName("");
    setNewPhone("");
    toast.success(`${name} added to Credit / Udhar customers`);
  };

  return (
    <div className="space-y-2 rounded-xl border bg-card p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="text-xs font-semibold">
            {copy.sign} {copy.title}
          </div>
          <div className="text-[11px] text-muted-foreground">{copy.hint}</div>
        </div>
        <b className={cn("num text-sm", kind === "sale" ? "text-danger" : "text-success")}>
          {formatINR(total)}
        </b>
      </div>

      {closedLines ? (
        closedLines.length ? (
          <div className="divide-y rounded-lg border text-xs">
            {closedLines.map((l, i) => (
              <div key={i} className="flex justify-between px-3 py-2">
                <span>
                  {nameOf(l.customerId)}
                  {l.vehicle && <span className="text-muted-foreground"> · {l.vehicle}</span>}
                </span>
                <b className="num">{formatINR(l.amount)}</b>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-muted-foreground">None</div>
        )
      ) : (
        <>
          {drafts.map((d) => {
            const c = s.customers.find((x) => x.id === d.customerId);
            const outstanding = c ? customerBalance(s, c.id) : 0;
            const amt = Number(d.amount) > 0 ? Number(d.amount) : 0;
            const warn =
              c && kind === "sale" && outstanding + amt > c.limit
                ? `Goes over the credit limit of ${formatINR(c.limit)}`
                : c && kind === "recovery" && amt > Math.max(0, outstanding)
                  ? `More than the ${formatINR(Math.max(0, outstanding))} outstanding (extra becomes advance)`
                  : null;
            return (
              <div key={d.key} className="space-y-1.5 rounded-lg border bg-muted/30 p-2">
                <div className="grid grid-cols-[1fr_7rem_auto] gap-2">
                  <NativeSelect
                    aria-label="Customer"
                    className="h-9 text-xs"
                    value={d.customerId}
                    onChange={(e) => {
                      if (e.target.value === "__new") {
                        setAdding(d.key);
                        return;
                      }
                      update(d.key, { customerId: e.target.value });
                    }}
                  >
                    <option value="">Select person…</option>
                    {customers.map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                    <option value="__new">+ New person…</option>
                  </NativeSelect>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Amount ₹"
                    aria-label="Udhar amount"
                    className="h-9 text-xs"
                    value={d.amount}
                    onChange={(e) => update(d.key, { amount: e.target.value })}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Remove line"
                    onClick={() => onChange((p) => p.filter((x) => x.key !== d.key))}
                  >
                    <Trash2 className="size-3.5 text-danger" />
                  </Button>
                </div>

                {kind === "sale" && c && (
                  <NativeSelect
                    aria-label="Vehicle"
                    className="h-8 text-xs"
                    value={d.vehicle}
                    onChange={(e) => update(d.key, { vehicle: e.target.value })}
                  >
                    <option value="">Vehicle (optional)</option>
                    {c.vehicles.map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </NativeSelect>
                )}

                {c && (
                  <div className="flex flex-wrap justify-between gap-1 text-[11px]">
                    <span className="text-muted-foreground">
                      Outstanding{" "}
                      <b className={outstanding > 0 ? "text-danger" : "text-success"}>
                        {formatINR(outstanding)}
                      </b>
                      {amt > 0 && (
                        <>
                          {" "}
                          → after:{" "}
                          <b>
                            {formatINR(kind === "sale" ? outstanding + amt : outstanding - amt)}
                          </b>
                        </>
                      )}
                    </span>
                    {c.phone && <span className="text-muted-foreground">{c.phone}</span>}
                  </div>
                )}
                {warn && (
                  <div className="text-[11px] font-medium text-warning-foreground">{warn}</div>
                )}

                {adding === d.key && (
                  <div className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-lg border border-dashed bg-card p-2">
                    <Input
                      autoFocus
                      placeholder="Name"
                      className="h-8 text-xs"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                    />
                    <Input
                      type="tel"
                      placeholder="Phone"
                      className="h-8 text-xs"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                    />
                    <Button type="button" size="sm" onClick={() => createCustomer(d.key)}>
                      <UserPlus className="size-3.5" /> Save
                    </Button>
                  </div>
                )}
              </div>
            );
          })}
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => onChange((p) => [...p, newUdharDraft()])}
          >
            <Plus className="size-3.5" /> {copy.add}
          </Button>
        </>
      )}
    </div>
  );
}
