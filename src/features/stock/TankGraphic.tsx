import Link from "next/link";
import { AlertTriangle, ChevronRight } from "lucide-react";
import type { Tank } from "@/data/types";
import type { TankToday } from "@/lib/domain/selectors";
import { formatL, formatNum } from "@/lib/format";
import { FUEL_VAR, FuelTag, Pill } from "@/components/shared/kit";
import { cn } from "@/lib/utils";

/** Graphical underground cylindrical fuel tank with animated liquid wave. */
export function TankCard({
  tank,
  stats,
  compact,
  linked = true,
}: {
  tank: Tank;
  stats: TankToday;
  compact?: boolean;
  /** Set to false on the tank's own page. */
  linked?: boolean;
}) {
  const low = stats.book <= tank.threshold;
  const critical = stats.book <= tank.threshold * 0.6 || stats.days < 1.5;
  const pct = Math.round(stats.percent);
  const color = FUEL_VAR[tank.fuel];

  const className = cn(
    "group block rounded-xl border bg-card shadow-card",
    linked && "transition-shadow hover:shadow-raised",
    compact ? "p-3" : "p-4",
    critical && "border-danger/50",
  );
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-sm font-semibold text-foreground">{tank.name}</span>
            {low && (
              <span
                className={cn(
                  "inline-flex items-center",
                  critical ? "text-danger" : "text-warning-foreground",
                )}
              >
                <AlertTriangle className="size-3.5" />
              </span>
            )}
          </div>
          <div className="mt-1 flex items-center gap-1.5">
            <FuelTag fuel={tank.fuel} />
            {low ? (
              <Pill tone={critical ? "danger" : "warning"}>
                {critical ? "Critical" : "Low stock"}
              </Pill>
            ) : (
              <Pill tone="success">Healthy</Pill>
            )}
          </div>
        </div>
        {linked && <ChevronRight className="size-4 shrink-0 text-muted-foreground" />}
      </div>

      {/* Underground cylindrical tank illustration */}
      <div
        className={cn(
          "relative mt-3 overflow-hidden rounded-[22px] border-2 border-border bg-muted/60",
          compact ? "h-20" : "h-28",
        )}
      >
        {/* Manhole caps on top */}
        <div className="pointer-events-none absolute inset-x-6 top-0 z-10 flex justify-between">
          <span className="h-1.5 w-6 rounded-b-sm bg-border" />
          <span className="h-1.5 w-8 rounded-b-sm bg-border" />
          <span className="h-1.5 w-6 rounded-b-sm bg-border" />
        </div>
        {/* Threshold marker line */}
        <div
          className="pointer-events-none absolute inset-x-0 z-10 border-t border-dashed border-danger/60"
          style={{ bottom: `${Math.min(95, (tank.threshold / tank.capacity) * 100)}%` }}
        />
        {/* Liquid level + wave */}
        <div
          className="absolute inset-x-0 bottom-0 transition-all duration-500"
          style={{ height: `${Math.max(6, pct)}%`, backgroundColor: color, opacity: 0.88 }}
        >
          <svg
            viewBox="0 0 200 12"
            preserveAspectRatio="none"
            className="animate-wave absolute -top-2.5 left-0 h-3 w-[200%]"
            style={{ fill: color }}
          >
            <path d="M0 6 Q 25 0 50 6 T 100 6 T 150 6 T 200 6 V 12 H 0 Z" />
          </svg>
        </div>
        {/* Glossy highlight + center readout */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-card/25 via-transparent to-foreground/15" />
        <div className="relative z-10 flex h-full flex-col items-center justify-center px-2 text-center">
          <span className="num rounded-md bg-card/88 px-2 py-0.5 text-base font-bold text-foreground shadow-sm backdrop-blur-xs">
            {formatL(stats.book)}
          </span>
          <span className="num mt-0.5 rounded bg-card/80 px-1.5 text-[11px] font-medium text-muted-foreground">
            {pct}% of {formatNum(tank.capacity)} L
          </span>
        </div>
      </div>

      {compact ? (
        <div className="mt-2.5 flex items-center justify-between text-xs text-muted-foreground">
          <span>
            Free: <b className="num text-foreground">{formatL(stats.available)}</b>
          </span>
          <span>~{stats.days.toFixed(1)}d left</span>
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-2.5 text-xs">
          <div>
            <div className="text-[11px] text-muted-foreground">Opening</div>
            <div className="num font-medium">{formatL(stats.opening)}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Received</div>
            <div className="num font-medium text-success">+{formatL(stats.received)}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Sold / Test</div>
            <div className="num font-medium">
              {formatL(stats.sold)} / {formatNum(stats.testing)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Free Space</div>
            <div className="num font-medium">{formatL(stats.available)}</div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Est. Days</div>
            <div className={cn("num font-medium", low && "text-danger")}>
              {stats.days.toFixed(1)} days
            </div>
          </div>
          <div>
            <div className="text-[11px] text-muted-foreground">Variation</div>
            <div className="num font-medium">
              {stats.variation == null
                ? "No dip"
                : `${stats.variation > 0 ? "+" : ""}${formatL(stats.variation)}`}
            </div>
          </div>
        </div>
      )}
    </>
  );

  return linked ? (
    <Link href={`/stock/${tank.id}`} className={className}>
      {content}
    </Link>
  ) : (
    <div className={className}>{content}</div>
  );
}
