"use client";

import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import type { TankToday } from "@/lib/domain/selectors";
import { minStockRefill } from "@/lib/domain/calc";
import { formatL } from "@/lib/format";
import type { FuelType, Tank, TankId } from "@/data/types";
import { Card, CardHead, FUEL_VAR, FuelTag, Input, Pill } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FUELS: FuelType[] = ["MS", "XP95", "HSD"];

/** Minimum stock per tank, and the litres needed to bring each tank and fuel back up to it. */
export function MinStockPlan({
  rows,
  onReceive,
}: {
  rows: Array<{ tank: Tank; stats: TankToday }>;
  onReceive: (tankId: TankId, litres: number) => void;
}) {
  const updateTank = useApp((s) => s.updateTank);
  const plan = rows.map(({ tank, stats }) => ({
    tank,
    stock: stats.book,
    need: minStockRefill(tank.threshold, stats.book),
  }));
  const total = plan.reduce((a, r) => a + r.need, 0);
  const shortTanks = plan.filter((r) => r.need > 0).length;

  const saveLimit = (tank: Tank, input: HTMLInputElement) => {
    const v = Number(input.value);
    if (input.value.trim() !== "" && v === tank.threshold) return;
    if (!Number.isFinite(v) || v < 1 || v > tank.capacity) {
      toast.error(`Enter a minimum between 1 L and ${formatL(tank.capacity)}.`);
      input.value = String(tank.threshold);
      return;
    }
    updateTank(tank.id, { threshold: v });
    toast.success(`${tank.name} minimum stock set to ${formatL(v)}`);
  };

  return (
    <Card>
      <CardHead
        title="Fuel Needed for Minimum Stock"
        subtitle={
          total > 0
            ? `Fill ${formatL(total)} in ${shortTanks} tank${shortTanks === 1 ? "" : "s"} to reach the minimum`
            : "Every tank is at or above its minimum"
        }
      />

      {/* Fuel-wise total */}
      <div className="grid grid-cols-3 gap-2 border-b p-3">
        {FUELS.map((fuel) => {
          const need = plan.filter((r) => r.tank.fuel === fuel).reduce((a, r) => a + r.need, 0);
          return (
            <div key={fuel} className="rounded-lg border bg-muted/40 px-3 py-2">
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <span className="size-2 rounded-full" style={{ backgroundColor: FUEL_VAR[fuel] }} />
                {fuel} needed
              </div>
              <div
                className={cn(
                  "num mt-0.5 text-base font-semibold",
                  need > 0 ? "text-danger" : "text-success",
                )}
              >
                {formatL(need)}
              </div>
            </div>
          );
        })}
      </div>

      {/* Tank-wise */}
      <div className="divide-y">
        {plan.map(({ tank, stock, need }) => (
          <div
            key={tank.id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3"
          >
            <div className="min-w-[160px] flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {tank.name} <FuelTag fuel={tank.fuel} />
              </div>
              <div className="mt-0.5 text-xs text-muted-foreground">
                Stock now <b className="num text-foreground">{formatL(stock)}</b> of{" "}
                {formatL(tank.capacity)}
              </div>
            </div>
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span>Min stock (L)</span>
              <Input
                key={tank.threshold}
                type="number"
                min="1"
                max={tank.capacity}
                aria-label={`${tank.name} minimum stock in litres`}
                defaultValue={tank.threshold}
                onBlur={(e) => saveLimit(tank, e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                className="h-8 w-24 text-xs"
              />
            </label>
            {need > 0 ? (
              <div className="flex items-center gap-3">
                <div className="text-right">
                  <div className="text-[11px] text-muted-foreground">Fill</div>
                  <div className="num text-sm font-bold text-danger">{formatL(need)}</div>
                </div>
                <Button size="sm" onClick={() => onReceive(tank.id, need)}>
                  Receive
                </Button>
              </div>
            ) : (
              <Pill tone="success">
                <CheckCircle2 className="size-3" /> Minimum OK
              </Pill>
            )}
          </div>
        ))}
      </div>
    </Card>
  );
}
