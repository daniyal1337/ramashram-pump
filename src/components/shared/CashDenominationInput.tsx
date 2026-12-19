"use client";

import { Banknote, RotateCcw } from "lucide-react";
import { DENOMINATIONS, denominationNoteCount, denominationTotal } from "@/lib/domain/calc";
import { formatINR } from "@/lib/format";
import type { CashDenominations, DenominationKey } from "@/data/types";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Interactive Indian currency note & coin counter (₹500 down to ₹1). */
export function CashDenominationInput({
  value,
  onChange,
  includeCoins = true,
}: {
  value: CashDenominations;
  onChange: (next: CashDenominations) => void;
  includeCoins?: boolean;
}) {
  const list: readonly DenominationKey[] = includeCoins
    ? DENOMINATIONS
    : ([500, 200, 100, 50, 20, 10] as const);
  const total = denominationTotal(value);
  const notes = denominationNoteCount(value);

  const setCount = (k: DenominationKey, raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, "");
    const num = cleaned === "" ? 0 : Math.min(99999, Number(cleaned));
    const next: CashDenominations = { ...value };
    if (num > 0) next[k] = num;
    else delete next[k];
    onChange(next);
  };

  return (
    <div className="rounded-xl border bg-muted/25 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
          <Banknote className="size-3.5 text-primary" />
          Cash Note Breakdown
        </div>
        {notes > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-[11px] text-muted-foreground"
            onClick={() => onChange({})}
          >
            <RotateCcw className="mr-1 size-3" /> Clear
          </Button>
        )}
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.5rem),1fr))] gap-1.5">
        {list.map((k) => {
          const qty = value[k] ?? 0;
          const sub = qty * k;
          const isCoin = k <= 5;
          return (
            <label
              key={k}
              className={cn(
                "flex items-center justify-between gap-1.5 rounded-lg border bg-card px-2 py-1.5 text-xs transition-colors",
                qty > 0 ? "border-primary/50 bg-primary-soft/25" : "border-border/80",
              )}
            >
              <span className="num w-14 shrink-0 font-semibold text-foreground">
                ₹{k}
                <span className="ml-0.5 text-[10px] font-normal text-muted-foreground">
                  {isCoin ? "c" : ""}
                </span>
              </span>
              <span className="text-muted-foreground">×</span>
              <input
                type="number"
                inputMode="numeric"
                min="0"
                step="1"
                aria-label={`₹${k} ${isCoin ? "coins" : "notes"} count`}
                placeholder="0"
                value={qty > 0 ? String(qty) : ""}
                onChange={(e) => setCount(k, e.target.value)}
                className="num h-7 w-16 rounded-md border border-input bg-background px-2 text-right text-xs font-medium outline-none pointer-coarse:text-base focus:border-accent focus:ring-2 focus:ring-accent/20"
              />
              <span className="num min-w-[4.25rem] text-right text-[11px] font-semibold text-muted-foreground">
                {sub > 0 ? formatINR(sub) : "₹0"}
              </span>
            </label>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center justify-between rounded-lg bg-primary-soft/50 px-3 py-2 text-xs">
        <span className="text-muted-foreground">
          Total Pieces: <b className="num text-foreground">{notes}</b>
        </span>
        <span className="font-semibold text-primary">
          Calculated Cash: <span className="num text-sm font-bold">{formatINR(total)}</span>
        </span>
      </div>
    </div>
  );
}

/** Compact note breakdown pills for deposit tables, pending approvals, and drawer history. */
export function DenominationBadges({
  denominations,
  className,
}: {
  denominations?: CashDenominations | null | undefined;
  className?: string;
}) {
  if (!denominations) return <span className="text-xs text-muted-foreground">—</span>;
  const items = DENOMINATIONS.filter((k) => (denominations[k] ?? 0) > 0);
  if (!items.length) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <div className={cn("flex flex-wrap gap-1", className)}>
      {items.map((k) => (
        <span
          key={k}
          className="num inline-flex items-center rounded-md border bg-muted/60 px-1.5 py-0.5 text-[10px] font-medium text-foreground"
          title={`₹${k} × ${denominations[k]} = ${formatINR(k * (denominations[k] ?? 0))}`}
        >
          ₹{k}×{denominations[k]}
        </span>
      ))}
    </div>
  );
}
