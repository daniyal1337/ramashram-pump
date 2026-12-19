"use client";

import * as React from "react";
import { Building2, CheckCircle2, Plus, Truck, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { formatDate, formatINR, formatL } from "@/lib/format";
import {
  Card,
  CardHead,
  DataTable,
  Field,
  FuelTag,
  Input,
  NativeSelect,
  PageHeader,
  Pill,
  Segmented,
  Stat,
} from "@/components/shared/kit";
import { AttachmentLink } from "@/components/shared/FileAttachment";
import { FormSheet } from "@/components/shared/FormSheet";
import { StockReceiptSheet } from "@/features/stock/StockReceiptSheet";
import { Button } from "@/components/ui/button";
import type { Purchase, Supplier } from "@/data/types";

export function PurchasesView() {
  const s = useApp();
  const [tab, setTab] = React.useState<"purchases" | "suppliers">("purchases");
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [supplierOpen, setSupplierOpen] = React.useState(false);
  const [payment, setPayment] = React.useState<Purchase | null>(null);
  const [payAmount, setPayAmount] = React.useState("");
  const [name, setName] = React.useState("");
  const [contact, setContact] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [type, setType] = React.useState<Supplier["type"]>("Fuel");
  const outstanding = s.purchases.reduce((a, p) => a + Math.max(0, p.amount - p.paid), 0);
  const addSupplier = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !contact.trim() || !phone.trim()) {
      toast.error("Complete supplier name, contact and phone.");
      return;
    }
    s.addSupplier({ name: name.trim(), contact: contact.trim(), phone: phone.trim(), type });
    toast.success("Supplier added");
    setSupplierOpen(false);
    setName("");
    setContact("");
    setPhone("");
  };
  const recordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payment) return;
    const value = Number(payAmount);
    const due = payment.amount - payment.paid;
    if (value <= 0 || value > due) {
      toast.error(`Enter an amount between ₹1 and ${formatINR(due)}.`);
      return;
    }
    s.recordSupplierPayment(payment.id, value);
    toast.success(`${formatINR(value)} supplier payment recorded`);
    setPayment(null);
    setPayAmount("");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Purchases & Suppliers"
        subtitle="Fuel procurement, tanker invoices and supplier dues"
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setSupplierOpen(true)}>
              <Building2 className="size-4" /> Add Supplier
            </Button>
            <Button onClick={() => setReceiptOpen(true)}>
              <Plus className="size-4" /> Receive Fuel
            </Button>
          </div>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Total Purchases"
          value={formatINR(s.purchases.reduce((a, p) => a + p.amount, 0))}
          sub={`${s.purchases.length} tanker receipts`}
          icon={Truck}
          tone="primary"
        />
        <Stat
          label="Fuel Received"
          value={formatL(s.purchases.reduce((a, p) => a + p.qty, 0))}
          sub="Across all recorded invoices"
          tone="accent"
        />
        <Stat
          label="Supplier Outstanding"
          value={formatINR(outstanding)}
          sub={`${s.purchases.filter((p) => p.status !== "paid").length} unpaid / partial invoices`}
          icon={WalletCards}
          tone="danger"
        />
        <Stat
          label="Suppliers"
          value={s.suppliers.length}
          sub="Fuel and services"
          icon={Building2}
          tone="success"
        />
      </div>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: "purchases", label: "Purchase Register" },
          { value: "suppliers", label: "Supplier Directory" },
        ]}
      />
      {tab === "purchases" ? (
        <Card>
          <CardHead
            title="Fuel Purchase Register"
            subtitle="Invoice, tanker, quantity and payment status"
          />
          <DataTable
            rows={s.purchases}
            rowKey={(p) => p.id}
            cols={[
              {
                key: "invoice",
                head: "Invoice / Date",
                cell: (p) => (
                  <div>
                    <div className="font-medium">{p.invoice}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(p.date)} · {p.time}
                    </div>
                    {p.attachment && <AttachmentLink file={p.attachment} />}
                  </div>
                ),
              },
              {
                key: "supplier",
                head: "Supplier / Tanker",
                cell: (p) => (
                  <div>
                    <div>{s.suppliers.find((x) => x.id === p.supplierId)?.name ?? "—"}</div>
                    <div className="text-xs text-muted-foreground">{p.tanker}</div>
                  </div>
                ),
              },
              {
                key: "fuel",
                head: "Fuel & Tank",
                cell: (p) => (
                  <div className="flex items-center gap-2">
                    <FuelTag fuel={p.fuel} />
                    <span>
                      {formatL(p.qty)} · {s.tanks.find((t) => t.id === p.tankId)?.name}
                    </span>
                  </div>
                ),
              },
              {
                key: "amount",
                head: "Invoice Amount",
                align: "right",
                cell: (p) => formatINR(p.amount),
              },
              {
                key: "due",
                head: "Balance Due",
                align: "right",
                cell: (p) => (
                  <span
                    className={p.amount > p.paid ? "font-semibold text-danger" : "text-success"}
                  >
                    {formatINR(p.amount - p.paid)}
                  </span>
                ),
              },
              {
                key: "status",
                head: "Status / Action",
                cell: (p) => (
                  <div className="flex items-center gap-2">
                    <Pill
                      tone={
                        p.status === "paid"
                          ? "success"
                          : p.status === "partial"
                            ? "warning"
                            : "danger"
                      }
                    >
                      {p.status}
                    </Pill>
                    {p.status !== "paid" && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPayment(p);
                          setPayAmount(String(p.amount - p.paid));
                        }}
                      >
                        Pay
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
            mobile={(p) => (
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-sm font-semibold">{p.invoice}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatDate(p.date)} · {p.tanker}
                    </div>
                    {p.attachment && <AttachmentLink file={p.attachment} />}
                  </div>
                  <Pill tone={p.status === "paid" ? "success" : "warning"}>{p.status}</Pill>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <FuelTag fuel={p.fuel} />
                  <span className="text-sm">{formatL(p.qty)}</span>
                  <span className="ml-auto num font-semibold">{formatINR(p.amount)}</span>
                </div>
                {p.status !== "paid" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="mt-2 w-full"
                    onClick={() => {
                      setPayment(p);
                      setPayAmount(String(p.amount - p.paid));
                    }}
                  >
                    Record payment · {formatINR(p.amount - p.paid)} due
                  </Button>
                )}
              </div>
            )}
          />
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {s.suppliers.map((sp) => (
            <Card key={sp.id} className="p-4">
              <div className="flex items-start justify-between">
                <div className="grid size-10 place-items-center rounded-lg bg-primary-soft text-primary">
                  <Building2 className="size-5" />
                </div>
                <Pill tone="primary">{sp.type}</Pill>
              </div>
              <h2 className="mt-3 font-semibold">{sp.name}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{sp.contact}</p>
              <a className="block py-1 text-xs text-accent" href={`tel:${sp.phone}`}>
                {sp.phone}
              </a>
              <div className="mt-3 border-t pt-3 text-xs text-muted-foreground">
                {s.purchases.filter((p) => p.supplierId === sp.id).length} fuel invoices ·{" "}
                {formatINR(
                  s.purchases
                    .filter((p) => p.supplierId === sp.id)
                    .reduce((a, p) => a + p.amount - p.paid, 0),
                )}{" "}
                due
              </div>
            </Card>
          ))}
        </div>
      )}
      <StockReceiptSheet open={receiptOpen} onOpenChange={setReceiptOpen} defaultTankId="hsd" />
      <FormSheet
        open={supplierOpen}
        onOpenChange={setSupplierOpen}
        title="Add Supplier"
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setSupplierOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="supplier-form" className="flex-1">
              Save Supplier
            </Button>
          </>
        }
      >
        <form id="supplier-form" onSubmit={addSupplier} className="space-y-3.5">
          <Field label="Supplier Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Contact Person">
            <Input value={contact} onChange={(e) => setContact(e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={phone} onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field label="Supplier Type">
            <NativeSelect
              value={type}
              onChange={(e) => setType(e.target.value as Supplier["type"])}
            >
              <option>Fuel</option>
              <option>Services</option>
            </NativeSelect>
          </Field>
        </form>
      </FormSheet>
      <FormSheet
        open={Boolean(payment)}
        onOpenChange={(o) => !o && setPayment(null)}
        title="Record Supplier Payment"
        description={
          payment
            ? `${payment.invoice} · ${formatINR(payment.amount - payment.paid)} outstanding`
            : ""
        }
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setPayment(null)}>
              Cancel
            </Button>
            <Button type="submit" form="payment-form" className="flex-1">
              <CheckCircle2 className="size-4" /> Confirm Payment
            </Button>
          </>
        }
      >
        <form id="payment-form" onSubmit={recordPayment}>
          <Field label="Payment Amount (₹)">
            <Input
              type="number"
              min="1"
              max={payment ? payment.amount - payment.paid : undefined}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
            />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
