"use client";

import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import { useApp } from "@/store/app-store";
import { tankToday } from "@/lib/domain/selectors";
import { deliveryFits } from "@/lib/domain/calc";
import { TODAY } from "@/data/mock";
import { formatINR, formatL } from "@/lib/format";
import type { Attachment, FuelType, TankId } from "@/data/types";
import { FileAttachment } from "@/components/shared/FileAttachment";
import { FormSheet } from "@/components/shared/FormSheet";
import { Field, Input, NativeSelect, Textarea } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { useOnOpen } from "@/hooks/use-on-open";

const DEFAULT_RATES: Record<FuelType, string> = { MS: "91.42", XP95: "98.90", HSD: "84.41" };

const nextInvoice = () => `INV-DEMO-${Math.floor(77200 + Math.random() * 500)}`;

export function StockReceiptSheet({
  open,
  onOpenChange,
  defaultTankId,
  defaultQty = 12000,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultTankId?: TankId;
  /** Litres filled in when the sheet opens. */
  defaultQty?: number | undefined;
}) {
  const s = useApp();
  const [tankId, setTankId] = React.useState<TankId>(defaultTankId ?? "hsd");
  const [supplierId, setSupplierId] = React.useState(s.suppliers[0]?.id ?? "s1");
  const [tanker, setTanker] = React.useState("DL 1GB 4410");
  const [invoice, setInvoice] = React.useState(nextInvoice);
  const [date, setDate] = React.useState(TODAY);
  const [qty, setQty] = React.useState("12000");
  const [rate, setRate] = React.useState(DEFAULT_RATES.HSD);
  const [notes, setNotes] = React.useState("");
  const [photo, setPhoto] = React.useState<Attachment | null>(null);
  const [overrideCap, setOverrideCap] = React.useState(false);

  const selectTank = (id: TankId) => {
    const fuel = s.tanks.find((t) => t.id === id)?.fuel;
    setTankId(id);
    if (fuel) setRate(DEFAULT_RATES[fuel]);
    setOverrideCap(false);
  };
  useOnOpen(open, () => {
    selectTank(defaultTankId ?? tankId);
    setQty(String(defaultQty));
  });

  const tank = s.tanks.find((t) => t.id === tankId) ?? s.tanks[0]!;
  const stats = tankToday(s, tank.id);
  const qtyNum = Number(qty) || 0;
  const rateNum = Number(rate) || 0;
  const amount = Math.round(qtyNum * rateNum * 100) / 100;
  const after = Math.round((stats.book + qtyNum) * 100) / 100;
  const fits = deliveryFits(tank.capacity, stats.book, qtyNum);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (qtyNum <= 0) {
      toast.error("Enter a valid delivery quantity in litres.");
      return;
    }
    if (rateNum <= 0) {
      toast.error("Enter a valid rate per litre.");
      return;
    }
    if (!tanker.trim() || !invoice.trim()) {
      toast.error("Tanker and invoice number are required.");
      return;
    }
    if (!fits && !overrideCap) {
      toast.error("Delivery exceeds tank capacity. Authorize override to continue.");
      return;
    }
    s.addFuelReceipt({
      date,
      supplierId,
      fuel: tank.fuel,
      tankId: tank.id,
      invoice: invoice.trim(),
      tanker: tanker.trim(),
      qty: qtyNum,
      rate: rateNum,
      amount,
      paid: 0,
      status: "pending",
      stockBefore: stats.book,
      notes: notes.trim(),
      hasInvoicePhoto: Boolean(photo),
      ...(photo ? { attachment: photo } : {}),
    });
    toast.success(`${formatL(qtyNum)} added to ${tank.name}`);
    onOpenChange(false);
    setInvoice(nextInvoice());
    setNotes("");
    setPhoto(null);
    setOverrideCap(false);
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add Fuel / Tanker Receipt"
      description="Record an incoming tanker delivery and update tank book stock."
      footer={
        <>
          <Button
            variant="outline"
            className="flex-1"
            type="button"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            className="flex-1"
            type="submit"
            form="stock-receipt-form"
            disabled={!fits && !overrideCap}
          >
            Confirm Delivery
          </Button>
        </>
      }
    >
      <form id="stock-receipt-form" onSubmit={submit} className="space-y-3.5">
        <Field label="Select Underground Tank">
          <NativeSelect value={tankId} onChange={(e) => selectTank(e.target.value as TankId)}>
            {s.tanks.map((t) => {
              const st = tankToday(s, t.id);
              return (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.fuel}) — Free {formatL(st.available)}
                </option>
              );
            })}
          </NativeSelect>
        </Field>

        <div className="grid grid-cols-3 gap-2 rounded-lg border bg-muted/40 p-3 text-xs">
          <div>
            <div className="text-muted-foreground">Before Delivery</div>
            <div className="num mt-0.5 font-semibold">{formatL(stats.book)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">Free Space</div>
            <div className="num mt-0.5 font-semibold text-accent">{formatL(stats.available)}</div>
          </div>
          <div>
            <div className="text-muted-foreground">After Delivery</div>
            <div className={`num mt-0.5 font-semibold ${fits ? "text-success" : "text-danger"}`}>
              {formatL(after)}
            </div>
          </div>
        </div>

        {!fits && (
          <div className="rounded-lg border border-danger/40 bg-danger-soft p-3 text-xs text-danger">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="size-4" /> Exceeds {formatL(tank.capacity)} tank capacity by{" "}
              {formatL(after - tank.capacity)}
            </div>
            <label className="mt-2 flex cursor-pointer items-center gap-2 text-foreground">
              <input
                type="checkbox"
                checked={overrideCap}
                onChange={(e) => setOverrideCap(e.target.checked)}
              />
              Owner reviewed &amp; authorized capacity override
            </label>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="Supplier">
            <NativeSelect value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              {s.suppliers
                .filter((sp) => sp.type === "Fuel")
                .map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.name}
                  </option>
                ))}
            </NativeSelect>
          </Field>
          <Field label="Delivery Date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tanker Number">
            <Input
              value={tanker}
              onChange={(e) => setTanker(e.target.value)}
              placeholder="DL 1GB 4410"
              required
            />
          </Field>
          <Field label="Invoice Number">
            <Input value={invoice} onChange={(e) => setInvoice(e.target.value)} required />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity Received (L)">
            <Input
              type="number"
              min="1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              required
            />
          </Field>
          <Field label="Rate per Litre (₹)">
            <Input
              type="number"
              min="1"
              step="0.01"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              required
            />
          </Field>
        </div>

        <div className="flex items-center justify-between rounded-lg bg-primary-soft px-3.5 py-2.5 text-sm">
          <span className="font-medium text-primary">Total Invoice Amount</span>
          <span className="num text-base font-bold text-primary">
            {formatINR(amount, { decimals: true })}
          </span>
        </div>

        <Field label="Invoice Photograph">
          <FileAttachment label="Attach tanker invoice photo" value={photo} onChange={setPhoto} />
        </Field>

        <Field label="Notes">
          <Textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Dip check, seal number, density..."
          />
        </Field>
      </form>
    </FormSheet>
  );
}
