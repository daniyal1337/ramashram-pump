"use client";

import * as React from "react";
import {
  ArrowRight,
  ArrowRightLeft,
  CheckCircle2,
  Camera,
  Clock,
  Droplets,
  IndianRupee,
  TriangleAlert,
} from "lucide-react";
import { useApp } from "@/store/app-store";
import { employeeName } from "@/lib/domain/selectors";
import { formatINR, formatL, formatMeter } from "@/lib/format";
import type { CAHandover, FuelType, ShiftId } from "@/data/types";
import {
  Avatar,
  Card,
  CardHead,
  Empty,
  FuelTag,
  Pill,
  Segmented,
  Stat,
} from "@/components/shared/kit";
import { cn } from "@/lib/utils";
import { PhotoViewer } from "@/components/shared/PhotoViewer";

const FUELS: FuelType[] = ["MS", "XP95", "HSD"];

interface Totals {
  count: number;
  open: number;
  litres: number;
  amount: number;
  shortage: number;
  byFuel: Record<FuelType, number>;
}

function totalsOf(list: CAHandover[]): Totals {
  const t: Totals = {
    count: list.length,
    open: 0,
    litres: 0,
    amount: 0,
    shortage: 0,
    byFuel: { MS: 0, XP95: 0, HSD: 0 },
  };
  for (const h of list) {
    if (!h.settlement) t.open++;
    else t.shortage += h.settlement.shortage;
    t.litres += h.totalLitres;
    t.amount += h.totalAmount;
    for (const r of h.readings) t.byFuel[r.fuel] = (t.byFuel[r.fuel] ?? 0) + r.litres;
  }
  return t;
}

/** "CA Handovers & Meter Readings Today": summary, shift-wise totals and one card per handover. */
export function HandoverBoard({ onOpen }: { onOpen: (id: string) => void }) {
  const s = useApp();
  const [shift, setShift] = React.useState<"all" | ShiftId>("all");
  const [photoOf, setPhotoOf] = React.useState<CAHandover | null>(null);

  const all = totalsOf(s.handovers);
  const list = (shift === "all" ? s.handovers : s.handovers.filter((h) => h.shift === shift))
    .slice()
    .sort((a, b) => b.time.localeCompare(a.time));

  return (
    <Card>
      <CardHead
        title="CA Handovers & Meter Readings Today"
        subtitle={
          s.handovers.length
            ? `${all.count} CA change${all.count > 1 ? "s" : ""} · ${all.open} open · tap a card to close the outgoing CA's account`
            : "Tap Change CA on any assigned nozzle pair to note closing/opening meters and auto-calculate fuel"
        }
      />

      <div className="space-y-4 p-4">
        {/* Day summary */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Total Sales"
            value={formatINR(all.amount)}
            sub="Calculated from meters"
            icon={IndianRupee}
            tone="success"
          />
          <Stat
            label="Fuel Sold"
            value={formatL(all.litres, 2)}
            sub={
              FUELS.filter((f) => all.byFuel[f] > 0)
                .map((f) => `${f} ${formatL(all.byFuel[f], 0)}`)
                .join(" · ") || "No readings yet"
            }
            icon={Droplets}
            tone="primary"
          />
          <Stat
            label="Handovers"
            value={all.count}
            sub={`${all.count - all.open} closed · ${all.open} open`}
            icon={ArrowRightLeft}
            tone={all.open > 0 ? "warning" : "default"}
          />
          <Stat
            label="Shortage"
            value={
              all.shortage > 0
                ? formatINR(all.shortage)
                : all.shortage < 0
                  ? `+${formatINR(-all.shortage)}`
                  : "—"
            }
            sub={all.shortage < 0 ? "Excess cash" : "From closed accounts"}
            icon={TriangleAlert}
            tone={all.shortage > 0 ? "danger" : "muted"}
          />
        </div>

        {/* Shift-wise totals */}
        <div className="grid gap-3 md:grid-cols-3">
          {s.shifts.map((sh) => {
            const t = totalsOf(s.handovers.filter((h) => h.shift === sh.id));
            const active = shift === sh.id;
            return (
              <button
                key={sh.id}
                type="button"
                onClick={() => setShift(active ? "all" : sh.id)}
                className={cn(
                  "rounded-xl border bg-card p-3.5 text-left transition-shadow hover:shadow-raised",
                  active && "border-primary ring-1 ring-primary",
                  sh.id === s.currentShift && !active && "border-primary/40",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Pill tone="primary">S{sh.id}</Pill>
                    <span className="text-sm font-semibold">{sh.name}</span>
                  </div>
                  {sh.id === s.currentShift ? (
                    <Pill tone="success" dot>
                      Running
                    </Pill>
                  ) : (
                    <span className="num text-[11px] text-muted-foreground">
                      {sh.start}–{sh.end}
                    </span>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Sales</div>
                    <div className="num text-base font-semibold text-success">
                      {formatINR(t.amount)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Fuel</div>
                    <div className="num text-base font-semibold text-primary">
                      {formatL(t.litres, 2)}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {FUELS.filter((f) => t.byFuel[f] > 0).map((f) => (
                    <span
                      key={f}
                      className="num rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground"
                    >
                      {f} {formatL(t.byFuel[f], 0)}
                    </span>
                  ))}
                </div>
                <div className="mt-2 flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                  <span>
                    {t.count} handover{t.count === 1 ? "" : "s"}
                    {t.open > 0 && <b className="ml-1 text-warning-foreground">· {t.open} open</b>}
                  </span>
                  <span className={t.shortage > 0 ? "font-semibold text-danger" : ""}>
                    Shortage {t.shortage > 0 ? formatINR(t.shortage) : "—"}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Handover cards */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {shift === "all" ? "All handovers" : `Shift ${shift} handovers`} · {list.length}
          </h3>
          <Segmented
            size="sm"
            value={shift}
            onChange={setShift}
            options={[
              { value: "all" as const, label: "All" },
              ...s.shifts.map((sh) => ({ value: sh.id, label: `Shift ${sh.id}` })),
            ]}
          />
        </div>

        {list.length === 0 ? (
          <Empty
            icon={ArrowRightLeft}
            title={s.handovers.length ? "No handovers in this shift" : "No CA handovers yet today"}
            hint="Click Change CA (Handover) above or click any assigned nozzle pair on the map."
          />
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {list.map((h) => (
              <HandoverCard
                key={h.id}
                h={h}
                onOpen={() => onOpen(h.id)}
                onPhoto={() => setPhotoOf(h)}
              />
            ))}
          </div>
        )}

        {/* Pump photo gallery */}
        <div className="space-y-2 border-t pt-4">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            <Camera className="size-3.5" /> Pump Photos · {list.filter((h) => h.photo).length}
          </h3>
          {list.some((h) => h.photo) ? (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              {list
                .filter((h) => h.photo)
                .map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => setPhotoOf(h)}
                    className="group overflow-hidden rounded-lg border bg-card text-left"
                  >
                    <img
                      src={h.photo!.url}
                      alt={`Pump ${h.pump} at ${h.time}`}
                      className="aspect-[4/3] w-full object-cover transition-transform group-hover:scale-105"
                    />
                    <div className="px-2 py-1.5 text-[11px]">
                      <div className="font-semibold">
                        S{h.shift} · Pump {h.pump} {h.side === "front" ? "Front" : "Back"}
                      </div>
                      <div className="truncate text-muted-foreground">
                        {h.time} · {employeeName(s, h.fromCaId)} → {employeeName(s, h.toCaId)}
                      </div>
                    </div>
                  </button>
                ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              No pump photos {shift === "all" ? "today" : `in Shift ${shift}`}. Take one with
              &quot;Pump Photo&quot; while doing a Change CA (Handover).
            </p>
          )}
        </div>
      </div>
      <PhotoViewer
        photo={photoOf?.photo ?? null}
        onClose={() => setPhotoOf(null)}
        caption={
          photoOf &&
          `Pump ${photoOf.pump} ${photoOf.side === "front" ? "Front" : "Back"} · Shift ${photoOf.shift} · ${photoOf.time} · ${employeeName(s, photoOf.fromCaId)} → ${employeeName(s, photoOf.toCaId)}`
        }
      />
    </Card>
  );
}

function HandoverCard({
  h,
  onOpen,
  onPhoto,
}: {
  h: CAHandover;
  onOpen: () => void;
  onPhoto: () => void;
}) {
  const s = useApp();
  const from = employeeName(s, h.fromCaId);
  const to = employeeName(s, h.toCaId);
  const st = h.settlement;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "flex cursor-pointer flex-col rounded-xl border bg-card text-left transition-shadow hover:shadow-raised",
        !st && "border-warning/60",
      )}
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5">
        <div className="flex items-center gap-1.5">
          <Pill tone="primary">S{h.shift}</Pill>
          <span className="text-sm font-semibold">
            Pump {h.pump} · {h.side === "front" ? "Front" : "Back"}
          </span>
        </div>
        <span className="num inline-flex items-center gap-1 text-[11px] text-muted-foreground">
          <Clock className="size-3" />
          {h.time}
        </span>
      </div>

      {/* Pump photo */}
      {h.photo ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onPhoto();
          }}
          className="group relative mx-3.5 mt-3 overflow-hidden rounded-lg border"
          aria-label="View pump photo"
        >
          <img
            src={h.photo.url}
            alt={`Pump ${h.pump} at handover`}
            className="h-28 w-full object-cover transition-transform group-hover:scale-105"
          />
          <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white">
            <Camera className="size-3" /> Pump photo · tap to enlarge
          </span>
        </button>
      ) : (
        <div className="mx-3.5 mt-3 flex items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-1.5 text-[11px] text-muted-foreground">
          <Camera className="size-3" /> No pump photo taken
        </div>
      )}

      {/* CA change */}
      <div className="flex items-center gap-2 px-3.5 pt-3">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          <Avatar name={from} size="xs" />
          <span className="truncate text-xs font-medium">{from}</span>
        </div>
        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
        <div className="flex min-w-0 flex-1 items-center justify-end gap-1.5">
          <span className="truncate text-xs font-semibold text-primary">{to}</span>
          <Avatar name={to} size="xs" />
        </div>
      </div>

      {/* Main figures */}
      <div className="grid grid-cols-2 gap-2 px-3.5 pt-3">
        <div className="rounded-lg bg-success-soft px-2.5 py-2">
          <div className="text-[11px] text-success">Total Sale</div>
          <div className="num text-lg font-semibold text-success">{formatINR(h.totalAmount)}</div>
        </div>
        <div className="rounded-lg bg-primary-soft px-2.5 py-2">
          <div className="text-[11px] text-primary">Fuel Sold</div>
          <div className="num text-lg font-semibold text-primary">{formatL(h.totalLitres, 2)}</div>
        </div>
      </div>

      {/* Meter readings */}
      <div className="space-y-1 px-3.5 pt-3">
        {h.readings.map((r) => (
          <div
            key={r.nozzleId}
            className="flex items-center justify-between gap-2 rounded-md bg-muted/50 px-2 py-1.5 text-[11px]"
          >
            <span className="flex items-center gap-1.5">
              <b>{r.nozzleId}</b>
              <FuelTag fuel={r.fuel} />
            </span>
            <span className="num text-muted-foreground">
              {formatMeter(r.opening)} → {formatMeter(r.closing)}
            </span>
            <span className="num font-semibold">{formatL(r.litres, 2)}</span>
          </div>
        ))}
      </div>

      {/* Settlement footer */}
      <div className="mt-3 flex items-center justify-between gap-2 border-t px-3.5 py-2.5">
        {st ? (
          <>
            <Pill tone="success" dot>
              <CheckCircle2 className="size-3" /> Closed · {st.accountType}
            </Pill>
            <span
              className={cn(
                "num text-xs font-semibold",
                st.shortage > 0
                  ? "text-danger"
                  : st.shortage < 0
                    ? "text-success"
                    : "text-muted-foreground",
              )}
            >
              {st.shortage > 0
                ? `Short ${formatINR(st.shortage)}`
                : st.shortage < 0
                  ? `Excess ${formatINR(-st.shortage)}`
                  : "No shortage"}
            </span>
          </>
        ) : (
          <>
            <Pill tone="warning" dot>
              Open
            </Pill>
            <span className="text-xs font-medium text-primary underline">Close account →</span>
          </>
        )}
      </div>
    </div>
  );
}
