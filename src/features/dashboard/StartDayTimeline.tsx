"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Banknote,
  Check,
  ChevronDown,
  Droplets,
  IndianRupee,
  Lock,
  Pencil,
  Sunrise,
  UserCog,
} from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { tankToday } from "@/lib/domain/selectors";
import { formatL, formatTime } from "@/lib/format";
import type { FuelType, TankId } from "@/data/types";
import { Card, FuelTag, Input, Pill } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FUELS: { fuel: FuelType; label: string }[] = [
  { fuel: "MS", label: "MS · Petrol" },
  { fuel: "XP95", label: "XP95 · Premium" },
  { fuel: "HSD", label: "HSD · Diesel" },
];

/** Allowed gap between physical dip and book stock before it is flagged (litres). */
const DIP_TOLERANCE = 50;

type StepState = "done" | "active" | "locked";

/**
 * Start-of-day timeline on the dashboard. Steps run in order:
 * 1. confirm today's fuel prices, 2. opening dip of every tank,
 * 3. CAs assigned for the running shift, 4. opening cash in the drawer.
 */
export function StartDayTimeline() {
  const s = useApp();
  const ds = s.dayStart.date === TODAY ? s.dayStart : null;
  const pricesDone = !!ds?.pricesAt;
  const dipsDone = !!ds?.dipsAt;
  const shiftPairs = s.assignments.filter((a) => a.shift === s.currentShift).length;
  const totalPairs = s.pumps.filter((p) => p.status === "active").length * 2;
  const assignDone = shiftPairs > 0;
  const openingCash = s.drawer.find((d) => d.type === "opening" && d.time.startsWith(TODAY));
  const cashDone = !!openingCash;
  const doneCount = [pricesDone, dipsDone, assignDone, cashDone].filter(Boolean).length;
  const allDone = doneCount === 4;

  const [editPrices, setEditPrices] = React.useState(false);
  const [editDips, setEditDips] = React.useState(false);
  const [collapsed, setCollapsed] = React.useState(allDone);

  const state = (done: boolean, unlocked: boolean, editing = false): StepState =>
    done && !editing ? "done" : unlocked ? "active" : "locked";

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <button
        type="button"
        onClick={() => setCollapsed((c) => !c)}
        className={cn(
          "flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3 text-left",
          allDone ? "bg-success-soft/60" : "bg-primary-soft/60",
        )}
      >
        <div className="flex items-center gap-3">
          <span
            className={cn(
              "grid size-9 place-items-center rounded-full",
              allDone ? "bg-success text-white" : "bg-primary text-primary-foreground",
            )}
          >
            {allDone ? <Check className="size-5" /> : <Sunrise className="size-5" />}
          </span>
          <div>
            <div className="text-sm font-semibold">
              {allDone ? "Day started · all checks complete" : "Start your day"}
            </div>
            <div className="text-xs text-muted-foreground">
              {allDone
                ? `Prices set at ${formatTime(ds!.pricesAt!)} · dips taken at ${formatTime(ds!.dipsAt!)}`
                : "Finish these steps in order before sales begin"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1">
            {[pricesDone, dipsDone, assignDone, cashDone].map((d, i) => (
              <span
                key={i}
                className={cn(
                  "h-1.5 w-6 rounded-full",
                  d ? "bg-success" : "bg-muted-foreground/25",
                )}
              />
            ))}
          </div>
          <span className="num text-xs font-semibold">{doneCount}/4</span>
          <ChevronDown className={cn("size-4 transition-transform", !collapsed && "rotate-180")} />
        </div>
      </button>

      {!collapsed && (
        <ol className="px-4 py-4">
          <Step
            n={1}
            icon={IndianRupee}
            title="Update today's fuel prices"
            state={state(pricesDone, true, editPrices)}
            summary={
              pricesDone && (
                <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
                  {FUELS.map(({ fuel }) => (
                    <span key={fuel} className="num">
                      <b>{fuel}</b> ₹{s.prices[fuel].toFixed(2)}
                      <PriceDelta now={s.prices[fuel]} before={ds?.previousPrices?.[fuel]} />
                    </span>
                  ))}
                  <span className="text-muted-foreground">
                    · {ds!.pricesBy} at {formatTime(ds!.pricesAt!)}
                  </span>
                </span>
              )
            }
            onEdit={() => setEditPrices(true)}
          >
            <PricesStep
              onDone={() => {
                setEditPrices(false);
              }}
            />
          </Step>

          <Step
            n={2}
            icon={Droplets}
            title="Record opening dip of all tanks"
            state={state(dipsDone, pricesDone, editDips)}
            lockedHint="Confirm today's prices first"
            summary={dipsDone && <DipSummary />}
            onEdit={() => setEditDips(true)}
          >
            <DipsStep onDone={() => setEditDips(false)} />
          </Step>

          <Step
            n={3}
            icon={UserCog}
            title={`Assign CAs for Shift ${s.currentShift}`}
            state={state(assignDone, dipsDone)}
            lockedHint="Record tank dips first"
            summary={
              <span>
                {shiftPairs} of {totalPairs} nozzle pairs assigned ·{" "}
                <Link href="/assign" className="text-primary underline">
                  open Assign CA
                </Link>
              </span>
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                No CA is assigned to a nozzle pair in Shift {s.currentShift} yet.
              </span>
              <Button asChild size="sm">
                <Link href="/assign">
                  Assign CAs <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </Step>

          <Step
            n={4}
            icon={Banknote}
            title="Count opening cash in drawer"
            state={state(cashDone, dipsDone)}
            lockedHint="Record tank dips first"
            last
            summary={
              openingCash && (
                <span className="num">
                  ₹{openingCash.amount.toLocaleString("en-IN")} by {openingCash.by} at{" "}
                  {formatTime(openingCash.time)}
                </span>
              )
            }
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                Enter the opening cash count (carried from yesterday) in the cash drawer.
              </span>
              <Button asChild size="sm">
                <Link href="/cash">
                  Open Cash Drawer <ArrowRight className="size-3.5" />
                </Link>
              </Button>
            </div>
          </Step>
        </ol>
      )}
    </Card>
  );
}

function Step({
  n,
  icon: Icon,
  title,
  state,
  summary,
  lockedHint,
  onEdit,
  last,
  children,
}: {
  n: number;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  state: StepState;
  summary?: React.ReactNode;
  lockedHint?: string;
  onEdit?: () => void;
  last?: boolean;
  children: React.ReactNode;
}) {
  return (
    <li className="relative flex gap-3 pb-5 last:pb-0">
      {!last && (
        <span
          className={cn(
            "absolute left-[15px] top-9 h-[calc(100%-2.25rem)] w-0.5",
            state === "done" ? "bg-success" : "bg-border",
          )}
        />
      )}
      <span
        className={cn(
          "relative z-10 grid size-8 shrink-0 place-items-center rounded-full border-2 text-xs font-bold",
          state === "done" && "border-success bg-success text-white",
          state === "active" && "border-primary bg-card text-primary",
          state === "locked" && "border-border bg-muted text-muted-foreground",
        )}
      >
        {state === "done" ? <Check className="size-4" /> : n}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon
              className={cn(
                "size-4",
                state === "locked" ? "text-muted-foreground" : "text-foreground",
              )}
            />
            <span
              className={cn("text-sm font-semibold", state === "locked" && "text-muted-foreground")}
            >
              {title}
            </span>
            {state === "done" && <Pill tone="success">Done</Pill>}
            {state === "active" && <Pill tone="primary">To do</Pill>}
            {state === "locked" && (
              <Pill tone="muted">
                <Lock className="size-3" /> Locked
              </Pill>
            )}
          </div>
          {state === "done" && onEdit && (
            <Button size="sm" variant="ghost" onClick={onEdit}>
              <Pencil className="size-3.5" /> Edit
            </Button>
          )}
        </div>
        {state === "done" && summary && <div className="mt-1 text-xs">{summary}</div>}
        {state === "locked" && lockedHint && (
          <div className="mt-1 text-xs text-muted-foreground">{lockedHint}</div>
        )}
        {state === "active" && <div className="mt-3">{children}</div>}
      </div>
    </li>
  );
}

function PriceDelta({ now, before }: { now: number; before?: number | undefined }) {
  if (before == null || Math.abs(now - before) < 0.005) return null;
  const up = now > before;
  return (
    <span className={cn("ml-1 text-[11px]", up ? "text-danger" : "text-success")}>
      {up ? "▲" : "▼"} {Math.abs(now - before).toFixed(2)}
    </span>
  );
}

function PricesStep({ onDone }: { onDone: () => void }) {
  const s = useApp();
  const [p, setP] = React.useState<Record<FuelType, string>>({
    MS: s.prices.MS.toFixed(2),
    XP95: s.prices.XP95.toFixed(2),
    HSD: s.prices.HSD.toFixed(2),
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = s.confirmDayPrices(
      { MS: Number(p.MS), XP95: Number(p.XP95), HSD: Number(p.HSD) },
      roleName(s.role),
    );
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Today's fuel prices confirmed");
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-3">
        {FUELS.map(({ fuel, label }) => {
          const changed = Math.abs(Number(p[fuel]) - s.prices[fuel]) >= 0.005;
          return (
            <label key={fuel} className="rounded-xl border bg-card p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium">{label}</span>
                <FuelTag fuel={fuel} />
              </div>
              <div className="relative mt-2">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                  ₹
                </span>
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  className="num pl-7 text-base font-semibold"
                  value={p[fuel]}
                  onChange={(e) => setP({ ...p, [fuel]: e.target.value })}
                />
              </div>
              <div className="mt-1 text-[11px] text-muted-foreground">
                Yesterday ₹{s.prices[fuel].toFixed(2)}
                {changed && <PriceDelta now={Number(p[fuel])} before={s.prices[fuel]} />}
              </div>
            </label>
          );
        })}
      </div>
      <div className="flex justify-end">
        <Button type="submit" size="sm">
          <Check className="size-4" /> Confirm Prices
        </Button>
      </div>
    </form>
  );
}

function DipsStep({ onDone }: { onDone: () => void }) {
  const s = useApp();
  const [dips, setDips] = React.useState<Record<string, string>>(() =>
    Object.fromEntries(s.tanks.map((t) => [t.id, t.dip != null ? String(t.dip) : ""])),
  );

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const missing = s.tanks.find((t) => dips[t.id] === "");
    if (missing) {
      toast.error(`Enter the dip reading for ${missing.name}.`);
      return;
    }
    const values = Object.fromEntries(s.tanks.map((t) => [t.id, Number(dips[t.id])])) as Record<
      TankId,
      number
    >;
    const res = s.saveOpeningDips(values, roleName(s.role));
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success("Opening dip readings saved");
    onDone();
  };

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {s.tanks.map((t) => {
          const book = tankToday(s, t.id).book;
          const raw = dips[t.id] ?? "";
          const v = raw === "" ? null : Number(raw);
          const diff = v == null || !Number.isFinite(v) ? null : v - book;
          const pct = v == null ? (book / t.capacity) * 100 : (v / t.capacity) * 100;
          const off = diff != null && Math.abs(diff) > DIP_TOLERANCE;
          return (
            <label
              key={t.id}
              className={cn("rounded-xl border bg-card p-3", off && "border-warning")}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate text-xs font-semibold">{t.name}</span>
                <FuelTag fuel={t.fuel} />
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full rounded-full bg-primary"
                  style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground">
                <span>Book {formatL(book)}</span>
                <span>Cap {formatL(t.capacity)}</span>
              </div>
              <Input
                type="number"
                min="0"
                max={t.capacity}
                step="0.01"
                placeholder="Dip (L)"
                className="num mt-2"
                value={raw}
                onChange={(e) => setDips({ ...dips, [t.id]: e.target.value })}
              />
              <div
                className={cn(
                  "mt-1 text-[11px]",
                  diff == null
                    ? "text-muted-foreground"
                    : off
                      ? "font-semibold text-warning-foreground"
                      : "text-success",
                )}
              >
                {diff == null
                  ? "Enter physical dip"
                  : Math.abs(diff) < 0.005
                    ? "Matches book stock"
                    : `${diff > 0 ? "+" : "−"}${formatL(Math.abs(diff), 2)} vs book${off ? " · check" : ""}`}
              </div>
            </label>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-muted-foreground">
          Differences above {DIP_TOLERANCE} L are flagged. Dips also update the Stock & Tanks page.
        </span>
        <Button type="submit" size="sm">
          <Check className="size-4" /> Save Dip Readings
        </Button>
      </div>
    </form>
  );
}

function DipSummary() {
  const s = useApp();
  const ds = s.dayStart;
  return (
    <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
      {s.tanks.map((t) => {
        const d = ds.dipVariation[t.id] ?? 0;
        return (
          <span key={t.id} className="num">
            <b>{t.name}</b> {formatL(t.dip ?? 0)}{" "}
            <span
              className={cn(
                "text-[11px]",
                Math.abs(d) > DIP_TOLERANCE
                  ? "font-semibold text-warning-foreground"
                  : "text-muted-foreground",
              )}
            >
              ({d >= 0 ? "+" : "−"}
              {formatL(Math.abs(d), 0)})
            </span>
          </span>
        );
      })}
      <span className="text-muted-foreground">
        · {ds.dipsBy} at {formatTime(ds.dipsAt!)}
      </span>
    </span>
  );
}
