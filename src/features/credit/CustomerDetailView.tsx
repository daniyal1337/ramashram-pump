"use client";

import * as React from "react";
import { ArrowDownLeft, ArrowUpRight, FileText, Phone, Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { customerBalance, customerStatus, employeeName } from "@/lib/domain/selectors";
import { TODAY } from "@/data/mock";
import { formatDate, formatINR, formatL } from "@/lib/format";
import {
  Avatar,
  Card,
  CardHead,
  DataTable,
  Empty,
  Field,
  FuelTag,
  Input,
  KV,
  NativeSelect,
  PageHeader,
  Pill,
  Progress,
  Stat,
  Textarea,
} from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import type { FuelType, ShiftId } from "@/data/types";
import { StatementSheet } from "@/features/credit/StatementSlip";

export function CustomerDetailView({ customerId }: { customerId: string }) {
  const s = useApp();
  const customer = s.customers.find((c) => c.id === customerId);
  const [kind, setKind] = React.useState<"purchase" | "payment">("purchase");
  const [open, setOpen] = React.useState(false);
  const [amount, setAmount] = React.useState("");
  const [fuel, setFuel] = React.useState<FuelType>("HSD");
  const [litres, setLitres] = React.useState("100");
  const [vehicle, setVehicle] = React.useState(customer?.vehicles[0] ?? "");
  const [caId, setCaId] = React.useState(s.employees.find((e) => e.role === "CA")?.id ?? "ca1");
  const [pump, setPump] = React.useState("1");
  const [shift, setShift] = React.useState<ShiftId>(s.currentShift);
  const [method, setMethod] = React.useState("UPI");
  const [reference, setReference] = React.useState("");
  const [note, setNote] = React.useState("");
  const [slipOpen, setSlipOpen] = React.useState(false);

  if (!customer)
    return (
      <Empty
        title="Customer account not found"
        hint="Return to the credit register and choose another customer."
      />
    );
  const balance = customerBalance(s, customer.id);
  const status = customerStatus(s, customer);
  const txns = s.creditTxns
    .filter((t) => t.customerId === customer.id)
    .sort((a, b) => b.date.localeCompare(a.date));
  const purchases = txns.filter((t) => t.kind === "purchase");
  const saleAmount = Math.round(Number(litres || 0) * s.prices[fuel] * 100) / 100;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = kind === "purchase" ? saleAmount : Number(amount);
    if (!Number.isFinite(value) || value <= 0) {
      toast.error("Enter a valid positive amount.");
      return;
    }
    if (kind === "purchase" && (!vehicle.trim() || Number(litres) <= 0)) {
      toast.error("Enter vehicle and litres for the credit sale.");
      return;
    }
    if (kind === "purchase") {
      s.addCreditTxn({
        customerId: customer.id,
        date: TODAY,
        kind,
        amount: value,
        fuel,
        litres: Number(litres),
        rate: s.prices[fuel],
        vehicle: vehicle.trim(),
        caId,
        pump: Number(pump),
        shift,
        note: note.trim(),
      });
      if (balance + value > customer.limit)
        toast.warning("Sale saved, but this account is now above its credit limit.");
      else toast.success(`Credit sale of ${formatINR(value)} saved`);
    } else {
      s.addCreditTxn({
        customerId: customer.id,
        date: TODAY,
        kind,
        amount: value,
        method,
        reference: reference.trim(),
        note: note.trim(),
      });
      toast.success(`Payment of ${formatINR(value)} received`);
    }
    setOpen(false);
    setAmount("");
    setReference("");
    setNote("");
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={customer.name}
        subtitle={`${customer.contactPerson} · Customer since ${formatDate(customer.since)}`}
        back="/credit"
        actions={
          <>
            <Button variant="outline" onClick={() => setSlipOpen(true)}>
              <FileText className="size-4" /> Statement Slip
            </Button>
            <Button onClick={() => setOpen(true)}>
              <Plus className="size-4" /> New Transaction
            </Button>
          </>
        }
      />
      <Card className="p-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <Avatar name={customer.name} size="lg" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{customer.name}</span>
                <Pill
                  tone={status === "Paid" ? "success" : status === "Pending" ? "warning" : "danger"}
                  dot
                >
                  {status}
                </Pill>
              </div>
              <a
                href={`tel:${customer.phone}`}
                className="flex items-center gap-1.5 py-1 text-xs text-muted-foreground"
              >
                <Phone className="size-3" />
                {customer.phone}
              </a>
              <div className="mt-0.5 text-xs text-muted-foreground">{customer.address}</div>
            </div>
          </div>
          <div className="min-w-52">
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-muted-foreground">Credit limit used</span>
              <span className="num font-semibold">
                {Math.round((balance / customer.limit) * 100)}%
              </span>
            </div>
            <Progress
              value={(balance / customer.limit) * 100}
              tone={balance > customer.limit ? "danger" : "warning"}
            />
            <div className="mt-1 flex justify-between text-xs text-muted-foreground">
              <span>{formatINR(balance)}</span>
              <span>Limit {formatINR(customer.limit)}</span>
            </div>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2 border-t pt-3">
          {customer.vehicles.map((v) => (
            <Pill key={v} tone="muted">
              {v}
            </Pill>
          ))}
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Current Outstanding"
          value={formatINR(balance)}
          tone={balance > 0 ? "danger" : "success"}
        />
        <Stat
          label="Total Credit Purchases"
          value={formatINR(purchases.reduce((a, t) => a + t.amount, 0))}
          sub={`${purchases.length} fuel transactions`}
          tone="primary"
        />
        <Stat
          label="Total Payments"
          value={formatINR(
            txns.filter((t) => t.kind === "payment").reduce((a, t) => a + t.amount, 0),
          )}
          tone="success"
        />
        <Stat
          label="Fuel on Credit"
          value={formatL(purchases.reduce((a, t) => a + (t.litres ?? 0), 0))}
          sub="All recorded purchases"
          tone="accent"
        />
      </div>
      <Card>
        <CardHead
          title="Credit Ledger"
          subtitle="Newest activity first · opening balance included in outstanding"
          action={
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setKind("payment");
                  setOpen(true);
                }}
              >
                <ArrowDownLeft className="size-4" /> Receive Payment
              </Button>
              <Button
                size="sm"
                onClick={() => {
                  setKind("purchase");
                  setOpen(true);
                }}
              >
                <ArrowUpRight className="size-4" /> Credit Sale
              </Button>
            </div>
          }
        />
        <DataTable
          rows={txns}
          rowKey={(t) => t.id}
          cols={[
            { key: "date", head: "Date", cell: (t) => formatDate(t.date) },
            {
              key: "type",
              head: "Transaction",
              cell: (t) => (
                <Pill tone={t.kind === "payment" ? "success" : "warning"}>
                  {t.kind === "payment" ? "Payment received" : "Fuel on credit"}
                </Pill>
              ),
            },
            {
              key: "details",
              head: "Details",
              cell: (t) =>
                t.kind === "purchase" ? (
                  <div className="flex items-center gap-2">
                    <FuelTag fuel={t.fuel ?? "MS"} />
                    <span>
                      {formatL(t.litres ?? 0, 1)} · {t.vehicle}
                    </span>
                  </div>
                ) : (
                  `${t.method ?? "Payment"}${t.reference ? ` · ${t.reference}` : ""}`
                ),
            },
            {
              key: "by",
              head: "Shift / CA",
              cell: (t) =>
                t.kind === "purchase"
                  ? `Shift ${t.shift} · ${employeeName(s, t.caId)}`
                  : t.note || "—",
            },
            {
              key: "amount",
              head: "Amount",
              align: "right",
              cell: (t) => (
                <span
                  className={
                    t.kind === "payment"
                      ? "font-semibold text-success"
                      : "font-semibold text-danger"
                  }
                >
                  {t.kind === "payment" ? "−" : "+"}
                  {formatINR(t.amount)}
                </span>
              ),
            },
          ]}
          mobile={(t) => (
            <div className="flex items-start justify-between gap-3">
              <div>
                <Pill tone={t.kind === "payment" ? "success" : "warning"}>
                  {t.kind === "payment" ? "Payment" : "Credit sale"}
                </Pill>
                <div className="mt-1.5 text-xs text-muted-foreground">{formatDate(t.date)}</div>
                <div className="mt-1 text-sm">
                  {t.kind === "purchase"
                    ? `${t.vehicle} · ${formatL(t.litres ?? 0)}`
                    : `${t.method} ${t.reference ?? ""}`}
                </div>
              </div>
              <span
                className={`num whitespace-nowrap font-semibold ${t.kind === "payment" ? "text-success" : "text-danger"}`}
              >
                {t.kind === "payment" ? "−" : "+"}
                {formatINR(t.amount)}
              </span>
            </div>
          )}
        />
      </Card>
      <StatementSheet customer={customer} open={slipOpen} onOpenChange={setSlipOpen} />
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title={kind === "purchase" ? "Record Credit Fuel Sale" : "Receive Customer Payment"}
        description={customer.name}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="credit-txn-form" className="flex-1">
              Save Transaction
            </Button>
          </>
        }
      >
        <form id="credit-txn-form" onSubmit={submit} className="space-y-3.5">
          <div className="grid grid-cols-2 rounded-lg bg-muted p-1">
            <Button
              type="button"
              variant={kind === "purchase" ? "default" : "ghost"}
              onClick={() => setKind("purchase")}
            >
              Credit Sale
            </Button>
            <Button
              type="button"
              variant={kind === "payment" ? "default" : "ghost"}
              onClick={() => setKind("payment")}
            >
              Payment
            </Button>
          </div>
          {kind === "purchase" ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Fuel">
                  <NativeSelect value={fuel} onChange={(e) => setFuel(e.target.value as FuelType)}>
                    <option value="MS">MS · Petrol</option>
                    <option value="XP95">XP95 Premium</option>
                    <option value="HSD">HSD · Diesel</option>
                  </NativeSelect>
                </Field>
                <Field label="Litres">
                  <Input
                    type="number"
                    min="0.1"
                    step="0.1"
                    value={litres}
                    onChange={(e) => setLitres(e.target.value)}
                  />
                </Field>
              </div>
              <Field label="Vehicle Number">
                <Input
                  list="customer-vehicles"
                  value={vehicle}
                  onChange={(e) => setVehicle(e.target.value)}
                  required
                />
                <datalist id="customer-vehicles">
                  {customer.vehicles.map((v) => (
                    <option key={v} value={v} />
                  ))}
                </datalist>
              </Field>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Pump">
                  <NativeSelect value={pump} onChange={(e) => setPump(e.target.value)}>
                    {s.pumps.map((p) => (
                      <option key={p.id}>{p.id}</option>
                    ))}
                  </NativeSelect>
                </Field>
                <Field label="Shift">
                  <NativeSelect
                    value={shift}
                    onChange={(e) => setShift(Number(e.target.value) as ShiftId)}
                  >
                    <option value={1}>Shift 1</option>
                    <option value={2}>Shift 2</option>
                    <option value={3}>Shift 3</option>
                  </NativeSelect>
                </Field>
                <Field label="Attendant" className="col-span-2 sm:col-span-1">
                  <NativeSelect value={caId} onChange={(e) => setCaId(e.target.value)}>
                    {s.employees
                      .filter((e) => e.role === "CA")
                      .map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.name}
                        </option>
                      ))}
                  </NativeSelect>
                </Field>
              </div>
              <div className="rounded-lg bg-primary-soft p-3">
                <KV
                  label={`Rate · ${formatINR(s.prices[fuel], { decimals: true })}/L`}
                  value={formatINR(saleAmount, { decimals: true })}
                  strong
                />
              </div>
            </>
          ) : (
            <>
              <Field label="Payment Amount (₹)">
                <Input
                  type="number"
                  min="1"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  autoFocus
                />
              </Field>
              <Field label="Payment Method">
                <NativeSelect value={method} onChange={(e) => setMethod(e.target.value)}>
                  <option>UPI</option>
                  <option>Cash</option>
                  <option>Bank Transfer (NEFT)</option>
                  <option>Bank Transfer (IMPS)</option>
                  <option>Cheque</option>
                </NativeSelect>
              </Field>
              <Field label="Reference / Cheque Number">
                <Input value={reference} onChange={(e) => setReference(e.target.value)} />
              </Field>
            </>
          )}
          <Field label="Note (optional)">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
