"use client";

import * as React from "react";
import { Plus, Ruler } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { tankToday } from "@/lib/domain/selectors";
import { TANK_HISTORY } from "@/data/mock";
import { formatDate, formatINR, formatL, formatNum } from "@/lib/format";
import type { Tank, TankId } from "@/data/types";
import {
  Card,
  CardHead,
  DataTable,
  Empty,
  Field,
  FuelTag,
  Input,
  KV,
  PageHeader,
  Pill,
} from "@/components/shared/kit";
import { TankCard } from "@/features/stock/TankGraphic";
import { StockReceiptSheet } from "@/features/stock/StockReceiptSheet";
import { Button } from "@/components/ui/button";

export function TankDetailView({ tankId }: { tankId: string }) {
  const tank = useApp((s) => s.tanks.find((t) => t.id === tankId));
  if (!tank)
    return <Empty title="Tank not found" hint="Return to Stock and choose one of the tanks." />;
  return <TankDetail tank={tank} />;
}

function TankDetail({ tank }: { tank: Tank }) {
  const s = useApp();
  const stats = tankToday(s, tank.id as TankId);
  const [dipInput, setDipInput] = React.useState(
    stats.dip != null ? String(stats.dip) : String(Math.round(stats.book)),
  );
  const [receiptOpen, setReceiptOpen] = React.useState(false);

  const history = TANK_HISTORY.filter((h) => h.tankId === tank.id);
  const prevClosing = history[0]?.closing ?? tank.opening;
  const totalAvailable = stats.opening + stats.received;
  const deliveries = s.purchases.filter((p) => p.tankId === tank.id);

  const saveDip = (e: React.FormEvent) => {
    e.preventDefault();
    const v = Number(dipInput);
    if (!Number.isFinite(v) || v < 0 || v > tank.capacity) {
      toast.error(`Enter a dip reading between 0 and ${formatL(tank.capacity)}.`);
      return;
    }
    s.setDip(tank.id, v);
    toast.success(`Physical dip updated to ${formatL(v)} for ${tank.name}`);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title={tank.name}
        subtitle={
          <span className="inline-flex items-center gap-2">
            <FuelTag fuel={tank.fuel} long />
            <span>
              Capacity {formatL(tank.capacity)} · Last delivery {formatDate(tank.lastDelivery)}
            </span>
          </span>
        }
        back="/stock"
        actions={
          <Button onClick={() => setReceiptOpen(true)}>
            <Plus className="mr-1.5 size-4" /> Add Fuel Delivery
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <TankCard tank={tank} stats={stats} linked={false} />

        {/* Book Stock Calculation Breakdown */}
        <Card className="p-4">
          <h2 className="mb-2 text-sm font-semibold">Today&apos;s Stock Calculation</h2>
          <div className="divide-y">
            <KV label="Previous Closing Stock" value={formatL(prevClosing)} />
            <KV label="Opening Stock" value={formatL(stats.opening)} />
            <KV
              label="(+) Fuel Purchase Received"
              value={<span className="text-success">+{formatL(stats.received)}</span>}
            />
            <KV label="Total Available Stock" value={formatL(totalAvailable)} strong />
            <KV label="(−) Fuel Sold" value={`-${formatL(stats.sold, 2)}`} />
            <KV label="(−) Testing Quantity" value={`-${formatL(stats.testing, 2)}`} />
            <KV label="Calculated Closing Book Stock" value={formatL(stats.book, 2)} strong />
          </div>
        </Card>

        {/* Physical Dip Reconciliation */}
        <Card className="p-4">
          <h2 className="mb-1 text-sm font-semibold">Physical Dip Reconciliation</h2>
          <p className="mb-3 text-xs text-muted-foreground">
            Record tank dip stick / ATG reading to calculate shortage or excess vs book stock.
          </p>
          <form onSubmit={saveDip} className="space-y-3">
            <Field label="Physical Dip Reading (Litres)">
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  max={tank.capacity}
                  value={dipInput}
                  onChange={(e) => setDipInput(e.target.value)}
                />
                <Button type="submit" variant="secondary">
                  <Ruler className="mr-1.5 size-4" /> Record Dip
                </Button>
              </div>
            </Field>
          </form>
          <div className="mt-4 divide-y rounded-lg border bg-muted/40 px-3 py-1">
            <KV label="Book Stock" value={formatL(stats.book, 2)} />
            <KV
              label="Physical Dip"
              value={stats.dip == null ? "Not recorded" : formatL(stats.dip, 2)}
            />
            <KV
              label="Stock Variation"
              strong
              value={
                stats.variation == null ? (
                  "—"
                ) : (
                  <Pill
                    tone={
                      stats.variation < -50 ? "danger" : stats.variation < 0 ? "warning" : "success"
                    }
                  >
                    {stats.variation > 0 ? "+" : ""}
                    {formatL(stats.variation, 2)} {stats.variation < 0 ? "(Shortage)" : "(Excess)"}
                  </Pill>
                )
              }
            />
          </div>
        </Card>
      </div>

      {/* Delivery history */}
      <Card>
        <CardHead
          title="Fuel Deliveries to This Tank"
          subtitle={`${deliveries.length} recorded tanker receipts`}
        />
        <DataTable
          rows={deliveries}
          rowKey={(d) => d.id}
          cols={[
            { key: "date", head: "Date", cell: (d) => formatDate(d.date) },
            {
              key: "invoice",
              head: "Invoice",
              cell: (d) => <span className="font-medium">{d.invoice}</span>,
            },
            { key: "tanker", head: "Tanker", cell: (d) => d.tanker },
            { key: "qty", head: "Qty", align: "right", cell: (d) => formatL(d.qty) },
            { key: "rate", head: "Rate", align: "right", cell: (d) => `₹${d.rate.toFixed(2)}` },
            { key: "amt", head: "Amount", align: "right", cell: (d) => formatINR(d.amount) },
            {
              key: "st",
              head: "Payment",
              cell: (d) => (
                <Pill
                  tone={
                    d.status === "paid" ? "success" : d.status === "partial" ? "warning" : "danger"
                  }
                >
                  {d.status}
                </Pill>
              ),
            },
          ]}
        />
      </Card>

      {/* Stock history */}
      <Card>
        <CardHead
          title="Daily Stock History"
          subtitle="Opening, received, sold, testing, book closing and physical dip"
        />
        <DataTable
          rows={history}
          rowKey={(h) => `${h.tankId}-${h.date}`}
          cols={[
            { key: "date", head: "Date", cell: (h) => formatDate(h.date) },
            { key: "op", head: "Opening", align: "right", cell: (h) => formatNum(h.opening) },
            {
              key: "rec",
              head: "Received",
              align: "right",
              cell: (h) =>
                h.received ? <span className="text-success">+{formatNum(h.received)}</span> : "—",
            },
            { key: "sold", head: "Sold", align: "right", cell: (h) => formatNum(h.sold) },
            { key: "test", head: "Testing", align: "right", cell: (h) => formatNum(h.testing) },
            {
              key: "cl",
              head: "Book Closing",
              align: "right",
              cell: (h) => <b>{formatNum(h.closing)}</b>,
            },
            { key: "dip", head: "Physical Dip", align: "right", cell: (h) => formatNum(h.dip) },
            {
              key: "var",
              head: "Var (L)",
              align: "right",
              cell: (h) => {
                const v = h.dip - h.closing;
                return (
                  <span className={v < -30 ? "font-medium text-danger" : "text-muted-foreground"}>
                    {v > 0 ? `+${v}` : v}
                  </span>
                );
              },
            },
          ]}
        />
      </Card>

      <StockReceiptSheet open={receiptOpen} onOpenChange={setReceiptOpen} defaultTankId={tank.id} />
    </div>
  );
}
