"use client";

import Link from "next/link";
import { CheckCircle2, Wrench, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import {
  assignmentFor,
  employeeName,
  pumpSaleToday,
  pumpState,
  tankToday,
  type PumpState,
} from "@/lib/domain/selectors";
import type { ShiftId, Side, TankId } from "@/data/types";
import { formatL } from "@/lib/format";
import { Avatar, FUEL_VAR, fuelClass, Pill } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const STATE_TONE: Record<PumpState, "success" | "accent" | "warning" | "danger" | "muted"> = {
  Active: "success",
  "CA assigned": "accent",
  Available: "muted",
  "Closing pending": "warning",
  Maintenance: "danger",
};

/**
 * Physical top-down forecourt layout from Ramashram Service Station site plan (10.11.2025):
 * FRONT / Main Road at top; Row 1 = Pumps 3, 2, 1; central vehicle driveway;
 * Row 2 = Pumps 6, 5, 4; 5 underground tanks to the side.
 */
export function ForecourtMap({
  shift,
  onPickPair,
  onPickPump,
}: {
  shift: ShiftId;
  onPickPair?: (pump: number, side: Side) => void;
  onPickPump?: (pump: number) => void;
}) {
  const s = useApp();
  const canSetMaintenance = s.role === "owner" || s.role === "manager";
  const row1 = [3, 2, 1];
  const row2 = [6, 5, 4];

  const toggleMaintenance = (pumpId: number, maint: boolean) => {
    if (maint) {
      s.setPumpStatus(pumpId, "active");
      toast.success(`Pump ${pumpId} is active again`);
      return;
    }
    const names = [
      ...new Set(
        s.assignments
          .filter((a) => a.pump === pumpId && a.shift === shift)
          .map((a) => employeeName(s, a.caId)),
      ),
    ];
    const note = names.length
      ? `\n\n${names.join(" and ")} will stay assigned in Shift ${shift}. Do any CA change first: the pump cannot be opened on the map during maintenance.`
      : "";
    if (!window.confirm(`Put Pump ${pumpId} under maintenance?${note}`)) return;
    s.setPumpStatus(pumpId, "maintenance");
    toast.success(`Pump ${pumpId} is under maintenance`);
  };

  const renderPump = (pumpId: number) => {
    const pump = s.pumps.find((p) => p.id === pumpId)!;
    const state = pumpState(s, pumpId, shift);
    const nozzles = s.nozzles.filter((n) => n.pump === pumpId);
    const frontNozzles = nozzles.filter((n) => n.side === "front");
    const backNozzles = nozzles.filter((n) => n.side === "back");
    const frontAsg = assignmentFor(s, pumpId, "front", shift);
    const backAsg = assignmentFor(s, pumpId, "back", shift);
    const sale = pumpSaleToday(s, pumpId);
    const maint = pump.status === "maintenance";

    const pairBtn = (side: Side, pairNozzles: typeof frontNozzles, asg: typeof frontAsg) => {
      const caName = asg ? employeeName(s, asg.caId) : null;
      return (
        <button
          type="button"
          disabled={maint}
          onClick={(e) => {
            e.stopPropagation();
            onPickPair?.(pumpId, side);
          }}
          className={cn(
            "flex w-full items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-left transition-colors",
            maint
              ? "cursor-not-allowed border-border/60 bg-muted/40 opacity-60"
              : asg
                ? "border-border bg-card hover:border-accent"
                : "border-dashed border-input bg-muted/30 hover:border-accent hover:bg-accent-soft/40",
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
              <span>{side}</span>
              <span className="flex items-center gap-0.5">
                {pairNozzles.map((n) => (
                  <span
                    key={n.id}
                    title={`${n.id} · ${n.fuel}`}
                    className={cn("inline-block size-2 rounded-full", fuelClass(n.fuel))}
                  />
                ))}
              </span>
            </div>
            {caName ? (
              <div className="mt-0.5 flex items-center gap-1.5">
                <Avatar name={caName} size="xs" />
                <span className="truncate text-xs font-medium text-foreground">
                  {caName.split(" ")[0]}
                </span>
              </div>
            ) : (
              <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                <UserPlus className="size-3" /> Assign CA
              </div>
            )}
          </div>
          <span className="num shrink-0 text-[10px] text-muted-foreground">
            N{pairNozzles[0]?.number}·{pairNozzles[1]?.number}
          </span>
        </button>
      );
    };

    const fuelsLabel = frontNozzles.map((n) => n.fuel).join(" · ");
    return (
      <div
        key={pumpId}
        role="button"
        tabIndex={0}
        aria-label={`Pump ${pumpId} details`}
        onClick={() => !maint && onPickPump?.(pumpId)}
        onKeyDown={(e) => e.key === "Enter" && !maint && onPickPump?.(pumpId)}
        className={cn(
          "group relative flex flex-col items-stretch",
          maint ? "cursor-default" : "cursor-pointer",
        )}
      >
        {/* Dispenser cabinet */}
        <div
          className={cn(
            "relative z-10 mx-auto w-full max-w-[220px] overflow-hidden rounded-t-2xl rounded-b-md border-2 bg-card shadow-raised",
            maint
              ? "border-danger"
              : state === "Closing pending"
                ? "border-warning"
                : "border-canopy",
          )}
        >
          {/* Brand header */}
          <div
            className={cn(
              "flex items-center justify-between px-2.5 py-1.5",
              maint ? "bg-danger text-danger-foreground" : "bg-canopy text-primary-foreground",
            )}
          >
            <span className="flex items-center gap-1.5 text-xs font-bold tracking-wide">
              <span className="grid size-5 place-items-center rounded bg-forecourt-line text-[11px] font-black text-forecourt">
                {maint ? <Wrench className="size-3" /> : pumpId}
              </span>
              PUMP {pumpId}
            </span>
            <span className="text-[10px] font-semibold opacity-85">{fuelsLabel}</span>
          </div>
          {/* LCD display */}
          <div className="mx-2 mt-2 rounded-md border border-foreground/20 bg-lcd px-2 py-1.5 font-mono text-lcd-text shadow-inner">
            <div className="flex items-baseline justify-between text-[9px] uppercase opacity-70">
              <span>Sale ₹</span>
              <span>Litres</span>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <span className="num truncate text-sm font-bold">
                {maint ? "-- OFF --" : Math.round(sale.amount).toLocaleString("en-IN")}
              </span>
              <span className="num text-xs font-semibold">
                {formatL(sale.litres).replace(" L", "")}
              </span>
            </div>
          </div>
          <div className="flex justify-center px-2 pt-1.5">
            <Pill tone={STATE_TONE[state]} dot className="px-1.5 text-[10px]">
              {state}
            </Pill>
          </div>
          {/* Nozzle holsters, front and back */}
          <div className="space-y-1.5 p-2">
            {pairBtn("front", frontNozzles, frontAsg)}
            {pairBtn("back", backNozzles, backAsg)}
            {canSetMaintenance && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-label={
                  maint
                    ? `Remove Pump ${pumpId} from maintenance`
                    : `Put Pump ${pumpId} under maintenance`
                }
                className={cn("w-full text-xs", maint ? "text-success" : "text-muted-foreground")}
                onKeyDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleMaintenance(pumpId, maint);
                }}
              >
                {maint ? <CheckCircle2 className="size-3.5" /> : <Wrench className="size-3.5" />}
                {maint ? "Make Active" : "Maintenance"}
              </Button>
            )}
          </div>
        </div>
        {/* Island kerb base */}
        <div className="mx-auto -mt-1 h-3 w-[calc(100%-8px)] max-w-[232px] rounded-b-lg bg-[repeating-linear-gradient(90deg,var(--forecourt-line)_0_14px,var(--asphalt)_14px_28px)] opacity-90" />
      </div>
    );
  };

  const tankMini = (id: TankId) => {
    const tank = s.tanks.find((t) => t.id === id)!;
    const st = tankToday(s, id);
    const low = st.book <= tank.threshold;
    return (
      <Link
        key={id}
        href={`/stock/${id}`}
        className={cn(
          "relative flex flex-col justify-between overflow-hidden rounded-lg border bg-card p-2 text-left transition-shadow hover:shadow-card",
          low && "border-danger/60",
        )}
      >
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-semibold text-foreground">
            {tank.name.replace(" Tank", "")}
          </span>
          <span className="num text-[10px] font-semibold text-muted-foreground">
            {Math.round(st.percent)}%
          </span>
        </div>
        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full"
            style={{ width: `${Math.max(4, st.percent)}%`, backgroundColor: FUEL_VAR[tank.fuel] }}
          />
        </div>
        <div className="num mt-1 text-[10px] text-muted-foreground">{formatL(st.book)}</div>
      </Link>
    );
  };

  const island = (label: string, ids: number[]) => (
    <div className="relative">
      {/* canopy lights */}
      <div className="mb-2 flex items-center justify-between rounded-md bg-canopy px-3 py-1 text-[10px] font-semibold uppercase tracking-widest text-primary-foreground shadow-card">
        <span className="min-w-0 truncate">{label}</span>
        <span className="hidden shrink-0 gap-1 sm:flex">
          {Array.from({ length: 6 }).map((_, i) => (
            <span
              key={i}
              className="size-1.5 rounded-full bg-forecourt-line shadow-[0_0_6px_var(--forecourt-line)]"
            />
          ))}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">{ids.map(renderPump)}</div>
    </div>
  );

  const lane = (text: string) => (
    <div className="relative flex items-center justify-center py-3">
      <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-forecourt-line/70" />
      <span className="relative rounded bg-asphalt px-3 text-[10px] font-bold uppercase tracking-[0.25em] text-forecourt-line">
        {text}
      </span>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-2xl border bg-asphalt text-primary-foreground shadow-card">
      {/* Main road */}
      <div className="relative bg-forecourt px-3 py-2">
        <div className="absolute inset-x-0 top-1/2 border-t-2 border-dashed border-primary-foreground/40" />
        <div className="relative flex items-center justify-between whitespace-nowrap text-[10px] font-bold uppercase tracking-wider sm:text-[11px] sm:tracking-[0.18em]">
          <span className="rounded bg-success px-2 py-0.5 text-success-foreground">▼ Entry</span>
          <span className="rounded bg-forecourt px-2 text-forecourt-line">Main Road · Front</span>
          <span className="rounded bg-danger px-2 py-0.5 text-danger-foreground">Exit ▲</span>
        </div>
      </div>
      {/* Brand totem */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-primary-foreground/10 px-3 py-2 md:px-5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-lg bg-forecourt-line text-sm font-black text-forecourt">
            R
          </span>
          <div className="leading-tight">
            <div className="text-sm font-bold">Ramashram Service Station</div>
            <div className="text-[10px] text-primary-foreground/70">
              6 Dispensers · 24 Nozzles · 5 Tanks
            </div>
          </div>
        </div>
        <div className="flex gap-1.5 font-mono text-[11px]">
          {(["MS", "XP95", "HSD"] as const).map((f) => {
            const rate = s.prices[f];
            return (
              <span
                key={f}
                className="flex items-center gap-1 rounded bg-lcd px-1.5 py-0.5 text-lcd-text"
              >
                <span className="size-2 rounded-full" style={{ backgroundColor: FUEL_VAR[f] }} />
                {f} ₹{rate.toFixed(2)}
              </span>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 p-3 md:p-5 xl:grid-cols-[1fr_240px]">
        <div>
          {island("Island 1 · Front Canopy (Pumps 3 · 2 · 1)", row1)}
          {lane("⟵ Vehicle Lane · Drive Slow ⟶")}
          {island("Island 2 · Rear Canopy (Pumps 6 · 5 · 4)", row2)}
        </div>

        <div className="flex flex-col gap-3">
          <div className="rounded-xl border-2 border-dashed border-forecourt-line/50 bg-forecourt/60 p-3">
            <div className="mb-2 flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-forecourt-line">
              <span>Underground Tanks</span>
              <span>⚠ No Smoking</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {tankMini("ms1")}
              {tankMini("ms3")}
              {tankMini("ms2")}
              {tankMini("xp95")}
            </div>
            <div className="mt-2">{tankMini("hsd")}</div>
          </div>
          <div className="grid grid-cols-2 gap-2 text-center text-[10px] font-semibold uppercase tracking-wider">
            <div className="rounded-lg bg-card/10 p-2">💨 Free Air</div>
            <div className="rounded-lg bg-card/10 p-2">💧 Water</div>
            <div className="col-span-2 rounded-lg bg-canopy p-2">🏢 Sales Office · Cashier</div>
          </div>
          <div className="flex flex-wrap gap-2 text-[10px] text-primary-foreground/80">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-fuel-ms" /> MS
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-fuel-xp" /> XP95
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-fuel-hsd" /> HSD
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
