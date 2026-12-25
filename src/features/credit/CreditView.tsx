"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CreditCard,
  FileText,
  Plus,
  Search,
  UsersRound,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import {
  customerBalance,
  customerStatus,
  lastTxnDate,
  totalOutstanding,
} from "@/lib/domain/selectors";
import { formatDate, formatINR } from "@/lib/format";
import {
  Avatar,
  Card,
  DataTable,
  Field,
  Input,
  NativeSelect,
  PageHeader,
  Pill,
  Progress,
  Stat,
  Textarea,
} from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import type { CreditStatus } from "@/lib/domain/selectors";
import type { CreditCustomer } from "@/data/types";
import { DailyCreditRegister } from "@/features/credit/DailyCreditRegister";
import { StatementSheet } from "@/features/credit/StatementSlip";

const tone = (status: CreditStatus) =>
  status === "Paid" ? "success" : status === "Pending" ? "warning" : "danger";

export function CreditView() {
  const s = useApp();
  const [query, setQuery] = React.useState("");
  const [filter, setFilter] = React.useState("All");
  const [open, setOpen] = React.useState(false);
  const [name, setName] = React.useState("");
  const [contact, setContact] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [vehicle, setVehicle] = React.useState("");
  const [opening, setOpening] = React.useState("0");
  const [limit, setLimit] = React.useState("50000");
  const [address, setAddress] = React.useState("");
  const [slipFor, setSlipFor] = React.useState<CreditCustomer | null>(null);

  const rows = s.customers.filter((c) => {
    const status = customerStatus(s, c);
    return (
      (filter === "All" || status === filter) &&
      `${c.name} ${c.contactPerson} ${c.phone} ${c.vehicles.join(" ")}`
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  });
  const overdue = s.customers.filter((c) =>
    ["Overdue", "Limit exceeded"].includes(customerStatus(s, c)),
  );
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contact.trim() || !phone.trim()) {
      toast.error("Enter customer, contact person and phone.");
      return;
    }
    if (Number(limit) <= 0 || Number(opening) < 0) {
      toast.error("Enter a valid opening balance and credit limit.");
      return;
    }
    s.addCustomer({
      name: name.trim(),
      contactPerson: contact.trim(),
      phone: phone.trim(),
      vehicles: vehicle
        .split(",")
        .map((v) => v.trim())
        .filter(Boolean),
      openingBalance: Number(opening),
      limit: Number(limit),
      since: TODAY,
      address: address.trim(),
    });
    toast.success(`${name.trim()} added to the credit register`);
    setOpen(false);
    setName("");
    setContact("");
    setPhone("");
    setVehicle("");
    setOpening("0");
    setAddress("");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Credit / Udhar"
        subtitle={`${s.customers.length} customer accounts · vehicle-wise credit ledger`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add Customer
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total Outstanding"
          value={formatINR(totalOutstanding(s))}
          sub="Across all active ledgers"
          icon={WalletCards}
          tone="danger"
        />
        <Stat
          label="Credit Customers"
          value={s.customers.length}
          sub={`${s.customers.reduce((a, c) => a + c.vehicles.length, 0)} registered vehicles`}
          icon={UsersRound}
          tone="primary"
        />
        <Stat
          label="Needs Follow-up"
          value={overdue.length}
          sub={
            overdue.length
              ? formatINR(overdue.reduce((a, c) => a + Math.max(0, customerBalance(s, c.id)), 0))
              : "No overdue accounts"
          }
          icon={CreditCard}
          tone={overdue.length ? "warning" : "success"}
        />
        <Stat
          label="Credit Transactions"
          value={s.creditTxns.length}
          sub={`${s.creditTxns.filter((t) => t.kind === "purchase").length} sales · ${s.creditTxns.filter((t) => t.kind === "payment").length} payments`}
          icon={ArrowUpRight}
          tone="accent"
        />
      </div>
      <DailyCreditRegister />
      <Card>
        <div className="flex flex-col gap-2 border-b p-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="Search customer, phone or vehicle…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <NativeSelect
            className="sm:w-48"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="All">All statuses</option>
            <option>Pending</option>
            <option>Paid</option>
            <option>Overdue</option>
            <option>Limit exceeded</option>
          </NativeSelect>
        </div>
        <DataTable
          rows={rows}
          rowKey={(c) => c.id}
          cols={[
            {
              key: "customer",
              head: "Customer",
              cell: (c) => (
                <Link href={`/credit/${c.id}`} className="flex items-center gap-2.5">
                  <Avatar name={c.name} size="sm" />
                  <span>
                    <span className="block font-medium">{c.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {c.contactPerson} · {c.vehicles.length} vehicles
                    </span>
                  </span>
                </Link>
              ),
            },
            {
              key: "status",
              head: "Status",
              cell: (c) => (
                <Pill tone={tone(customerStatus(s, c))} dot>
                  {customerStatus(s, c)}
                </Pill>
              ),
            },
            {
              key: "limit",
              head: "Limit used",
              cell: (c) => {
                const pct = c.limit ? (Math.max(0, customerBalance(s, c.id)) / c.limit) * 100 : 0;
                return (
                  <div className="w-32">
                    <div className="mb-1 flex justify-between text-xs">
                      <span>{Math.round(pct)}%</span>
                      <span>{formatINR(c.limit)}</span>
                    </div>
                    <Progress
                      value={pct}
                      tone={pct > 100 ? "danger" : pct > 75 ? "warning" : "accent"}
                    />
                  </div>
                );
              },
            },
            {
              key: "last",
              head: "Last activity",
              cell: (c) => {
                const d = lastTxnDate(s, c.id);
                return d ? formatDate(d) : "—";
              },
            },
            {
              key: "balance",
              head: "Outstanding",
              align: "right",
              cell: (c) => (
                <span
                  className={
                    customerBalance(s, c.id) > 0
                      ? "font-semibold text-danger"
                      : "font-semibold text-success"
                  }
                >
                  {formatINR(customerBalance(s, c.id))}
                </span>
              ),
            },
            {
              key: "slip",
              head: "",
              align: "right",
              cell: (c) => (
                <Button size="sm" variant="outline" onClick={() => setSlipFor(c)}>
                  <FileText className="size-3.5" /> Slip
                </Button>
              ),
            },
          ]}
          mobile={(c) => (
            <Link href={`/credit/${c.id}`} className="block">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Avatar name={c.name} size="sm" />
                  <div>
                    <div className="text-sm font-semibold">{c.name}</div>
                    <div className="text-xs text-muted-foreground">{c.vehicles.join(" · ")}</div>
                  </div>
                </div>
                <Pill tone={tone(customerStatus(s, c))}>{customerStatus(s, c)}</Pill>
              </div>
              <div className="mt-3 flex items-end justify-between">
                <span className="text-xs text-muted-foreground">Limit {formatINR(c.limit)}</span>
                <span className="num text-base font-semibold">
                  {formatINR(customerBalance(s, c.id))}
                </span>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="mt-2 w-full"
                onClick={(e) => {
                  e.preventDefault();
                  setSlipFor(c);
                }}
              >
                <FileText className="size-3.5" /> Statement Slip
              </Button>
            </Link>
          )}
        />
      </Card>
      <StatementSheet
        customer={slipFor}
        open={slipFor !== null}
        onOpenChange={(o) => {
          if (!o) setSlipFor(null);
        }}
      />
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Add Credit Customer"
        description="Create a customer ledger with approved credit limit and vehicles."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" form="customer-form" className="flex-1">
              Add Customer
            </Button>
          </>
        }
      >
        <form id="customer-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Business / Customer Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Contact Person">
              <Input value={contact} onChange={(e) => setContact(e.target.value)} required />
            </Field>
            <Field label="Phone">
              <Input value={phone} onChange={(e) => setPhone(e.target.value)} required />
            </Field>
          </div>
          <Field label="Vehicle Numbers" hint="Separate multiple vehicle numbers with commas">
            <Input
              value={vehicle}
              onChange={(e) => setVehicle(e.target.value)}
              placeholder="DL 1AB 1234, DL 1AB 1235"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Opening Balance (₹)">
              <Input
                type="number"
                min="0"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
              />
            </Field>
            <Field label="Credit Limit (₹)">
              <Input
                type="number"
                min="1"
                value={limit}
                onChange={(e) => setLimit(e.target.value)}
              />
            </Field>
          </div>
          <Field label="Address">
            <Textarea value={address} onChange={(e) => setAddress(e.target.value)} />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
