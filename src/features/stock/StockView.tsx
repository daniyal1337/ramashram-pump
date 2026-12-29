"use client";

import * as React from "react";
import Link from "next/link";
import { Droplets, Plus, Truck, AlertTriangle } from "lucide-react";
import { useApp } from "@/store/app-store";
import { tankToday, totalStock } from "@/lib/domain/selectors";
import { recommendedRefill, refillPriority, type RefillPriority } from "@/lib/domain/calc";
import { formatL, formatNum } from "@/lib/format";
import {
  Card,
  CardHead,
  FuelTag,
  PageHeader,
  Pill,
  SectionTitle,
  Stat,
} from "@/components/shared/kit";
import { TankCard } from "@/features/stock/TankGraphic";
import { MinStockPlan } from "@/features/stock/MinStockPlan";
import { StockReceiptSheet } from "@/features/stock/StockReceiptSheet";
import { Button } from "@/components/ui/button";
import type { TankId } from "@/data/types";

const PRIO_TONE: Record<RefillPriority, "danger" | "warning" | "accent" | "muted"> = {
  Critical: "danger",
  High: "warning",
  Medium: "accent",
  Low: "muted",
};

export function StockView() {
  const s = useApp();
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [receiptTank, setReceiptTank] = React.useState<TankId>("hsd");
  const [receiptQty, setReceiptQty] = React.useState<number>();

  const totalCap = s.tanks.reduce((a, t) => a + t.capacity, 0);
  const bookTotal = totalStock(s);
  const freeTotal = Math.max(0, totalCap - bookTotal);

  const rows = s.tanks.map((t) => {
    const stats = tankToday(s, t.id);
    const prio = refillPriority(stats.book, t.threshold, stats.days);
    const rec = recommendedRefill(t.capacity, stats.book);
    return { tank: t, stats, prio, rec };
  });

  const ranked = [...rows].sort((a, b) => a.stats.days - b.stats.days);
  const urgent = ranked[0];

  const openReceipt = (id: TankId, litres?: number) => {
    setReceiptQty(litres);
    setReceiptTank(id);
    setSheetOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Stock & Underground Tanks"
        subtitle="5 underground tanks · 40,000 L each · 2,00,000 L total capacity"
        actions={
          <Button onClick={() => openReceipt(urgent?.tank.id ?? "hsd")}>
            <Plus className="mr-1.5 size-4" /> Add Fuel Stock
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Total Book Stock"
          value={formatL(bookTotal)}
          sub={`${Math.round((bookTotal / totalCap) * 100)}% filled`}
          icon={Droplets}
          tone="primary"
        />
        <Stat
          label="Total Free Capacity"
          value={formatL(freeTotal)}
          sub={`Out of ${formatL(totalCap)}`}
          icon={Truck}
          tone="accent"
        />
        <Stat
          label="Lowest Stock Tank"
          value={urgent ? urgent.tank.name : "—"}
          sub={
            urgent ? `${formatL(urgent.stats.book)} · ~${urgent.stats.days.toFixed(1)} days` : ""
          }
          icon={AlertTriangle}
          tone={urgent && urgent.stats.book <= urgent.tank.threshold ? "danger" : "warning"}
        />
        <Stat
          label="Low-Stock Tanks"
          value={rows.filter((r) => r.stats.book <= r.tank.threshold).length}
          sub="At or below minimum stock"
          tone={rows.some((r) => r.stats.book <= r.tank.threshold) ? "danger" : "success"}
        />
      </div>

      <MinStockPlan rows={rows} onReceive={openReceipt} />

      <div>
        <SectionTitle>Underground Tanks — Click any tank for dip &amp; history</SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {rows.map(({ tank, stats }) => (
            <TankCard key={tank.id} tank={tank} stats={stats} />
          ))}
        </div>
      </div>

      {/* Refill Recommendation Engine */}
      <Card>
        <CardHead
          title="Which Tank Should Be Filled?"
          subtitle="Priority ranked by estimated days remaining and minimum stock (demo calculations)"
        />
        <div className="divide-y">
          {ranked.map(({ tank, stats, prio, rec }) => (
            <div
              key={tank.id}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
            >
              <div className="min-w-[180px] flex-1">
                <div className="flex items-center gap-2">
                  <Link
                    href={`/stock/${tank.id}`}
                    className="text-sm font-semibold hover:underline"
                  >
                    {tank.name}
                  </Link>
                  <FuelTag fuel={tank.fuel} />
                  <Pill tone={PRIO_TONE[prio]} dot>
                    {prio}
                  </Pill>
                </div>
                <div className="mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground">
                  <span>
                    Stock: <b className="num text-foreground">{formatL(stats.book)}</b>
                  </span>
                  <span>
                    Free: <b className="num text-foreground">{formatL(stats.available)}</b>
                  </span>
                  <span>
                    Avg daily: <b className="num text-foreground">{formatL(tank.avgDaily)}/d</b>
                  </span>
                  <span>
                    Est. left: <b className="num text-foreground">{stats.days.toFixed(1)} days</b>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="text-right">
                  <div className="text-[11px] text-muted-foreground">Max Tanker Load</div>
                  <div className="num text-sm font-semibold text-primary">
                    {rec > 0 ? `${formatNum(rec)} L` : "No room"}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant={prio === "Critical" || prio === "High" ? "default" : "outline"}
                  onClick={() => openReceipt(tank.id)}
                >
                  Receive
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <StockReceiptSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        defaultTankId={receiptTank}
        defaultQty={receiptQty}
      />
    </div>
  );
}
