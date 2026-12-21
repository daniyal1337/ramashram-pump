"use client";

// Shared building blocks for every module: page header, cards, stats, pills, fields.
import * as React from "react";
import Link from "next/link";
import { ChevronLeft, Inbox } from "lucide-react";
import { cn } from "@/lib/utils";
import type { FuelType } from "@/data/types";
import { initials } from "@/lib/format";

export function PageHeader({
  title,
  subtitle,
  back,
  actions,
}: {
  title: string;
  subtitle?: React.ReactNode;
  back?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {back && (
          <Link
            href={back}
            className="-ml-1 grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted"
            aria-label="Back"
          >
            <ChevronLeft className="size-5" />
          </Link>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-semibold tracking-tight text-foreground md:text-2xl">
            {title}
          </h1>
          {subtitle && <div className="mt-0.5 text-sm text-muted-foreground">{subtitle}</div>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "min-w-0 rounded-xl border bg-card text-card-foreground shadow-card",
        className,
      )}
      {...p}
    >
      {children}
    </div>
  );
}

export function CardHead({
  title,
  subtitle,
  action,
  className,
}: {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-start justify-between gap-x-3 gap-y-2 border-b px-4 py-3",
        className,
      )}
    >
      <div className="min-w-0 flex-1 basis-48">
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {subtitle && <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

type Tone = "default" | "success" | "warning" | "danger" | "accent" | "primary" | "muted";

const toneText: Record<Tone, string> = {
  default: "text-foreground",
  success: "text-success",
  warning: "text-warning-foreground",
  danger: "text-danger",
  accent: "text-accent",
  primary: "text-primary",
  muted: "text-muted-foreground",
};
const toneSoft: Record<Tone, string> = {
  default: "bg-muted text-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-foreground",
  danger: "bg-danger-soft text-danger",
  accent: "bg-accent-soft text-accent",
  primary: "bg-primary-soft text-primary",
  muted: "bg-muted text-muted-foreground",
};

export function Stat({
  label,
  value,
  sub,
  icon: Icon,
  tone = "default",
  to,
  className,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ComponentType<{ className?: string }>;
  tone?: Tone;
  to?: string;
  className?: string;
}) {
  const body = (
    <Card
      className={cn(
        "@container h-full p-3.5 md:p-4",
        to && "transition-shadow hover:shadow-raised",
        className,
      )}
    >
      <div className="flex min-h-7 items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
        {Icon && (
          <span
            className={cn(
              "hidden size-7 shrink-0 place-items-center rounded-lg @[7rem]:grid",
              toneSoft[tone],
            )}
          >
            <Icon className="size-3.5" />
          </span>
        )}
      </div>
      <div
        className={cn(
          "num mt-1.5 text-lg font-semibold tracking-tight md:text-xl",
          toneText[tone === "default" ? "default" : tone],
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-0.5 text-xs text-muted-foreground">{sub}</div>}
    </Card>
  );
  return to ? (
    <Link href={to} className="block">
      {body}
    </Link>
  ) : (
    body
  );
}

export function Pill({
  tone = "default",
  children,
  className,
  dot,
}: {
  tone?: Tone;
  children: React.ReactNode;
  className?: string;
  dot?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium",
        toneSoft[tone],
        className,
      )}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export const FUEL_SHORT: Record<FuelType, string> = { MS: "Petrol", XP95: "XP95", HSD: "Diesel" };

export function fuelClass(f: FuelType) {
  return f === "MS" ? "bg-fuel-ms" : f === "XP95" ? "bg-fuel-xp" : "bg-fuel-hsd";
}
export function fuelSoftClass(f: FuelType) {
  return f === "MS"
    ? "bg-fuel-ms-soft text-fuel-ms"
    : f === "XP95"
      ? "bg-fuel-xp-soft text-fuel-xp"
      : "bg-fuel-hsd-soft text-fuel-hsd";
}
export const FUEL_VAR: Record<FuelType, string> = {
  MS: "var(--fuel-ms)",
  XP95: "var(--fuel-xp)",
  HSD: "var(--fuel-hsd)",
};

export function FuelTag({
  fuel,
  long,
  className,
}: {
  fuel: FuelType;
  long?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold",
        fuelSoftClass(fuel),
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", fuelClass(fuel))} />
      {long
        ? fuel === "MS"
          ? "MS · Petrol"
          : fuel === "XP95"
            ? "XP95 Premium"
            : "HSD · Diesel"
        : FUEL_SHORT[fuel]}
    </span>
  );
}

const AVATAR_TONES = [
  "bg-primary text-primary-foreground",
  "bg-secondary text-secondary-foreground",
  "bg-accent text-accent-foreground",
  "bg-fuel-hsd text-primary-foreground",
  "bg-fuel-xp text-primary-foreground",
];

export function Avatar({
  name,
  size = "md",
  className,
}: {
  name: string;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const idx = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length;
  const sz = {
    xs: "size-5 text-[9px]",
    sm: "size-7 text-[10px]",
    md: "size-9 text-xs",
    lg: "size-12 text-sm",
    xl: "size-16 text-lg",
  }[size];
  return (
    <span
      className={cn(
        "inline-grid shrink-0 place-items-center rounded-full font-semibold ring-2 ring-card",
        AVATAR_TONES[idx],
        sz,
        className,
      )}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

export function KV({
  label,
  value,
  className,
  strong,
}: {
  label: React.ReactNode;
  value: React.ReactNode;
  className?: string;
  strong?: boolean;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-3 py-1.5 text-sm", className)}>
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          "num text-right",
          strong ? "font-semibold text-foreground" : "font-medium text-foreground",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function Empty({
  title,
  hint,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  hint?: string;
  icon?: React.ComponentType<{ className?: string }>;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <span className="grid size-11 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-sm font-medium text-foreground">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-xs text-muted-foreground">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Segmented<T extends string | number>({
  value,
  onChange,
  options,
  className,
  size = "md",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { value: T; label: React.ReactNode }[];
  className?: string;
  size?: "sm" | "md";
}) {
  return (
    <div
      className={cn(
        "no-scrollbar inline-flex max-w-full overflow-x-auto rounded-lg bg-muted p-0.5",
        className,
      )}
      role="tablist"
    >
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="tab"
          aria-selected={o.value === value}
          onClick={() => onChange(o.value)}
          className={cn(
            "whitespace-nowrap rounded-md font-medium transition-colors",
            size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-sm",
            o.value === value
              ? "bg-card text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
  className,
  required,
}: {
  label: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1 block text-xs font-medium text-foreground">
        {label}
        {required && (
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        )}
      </span>
      {children}
      {error ? (
        <span className="mt-1 block text-xs text-danger">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

// iPhones zoom the page when a field under 16px is focused, hence the larger touch size.
export const inputCls =
  "h-10 w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground shadow-sm outline-none pointer-coarse:text-base placeholder:text-muted-foreground focus:border-accent focus:ring-2 focus:ring-accent/20 disabled:bg-muted disabled:text-muted-foreground";

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      // Browsers reject decimals, and values off the min/step grid, unless step is "any".
      step={p.type === "number" ? "any" : undefined}
      {...p}
      className={cn(inputCls, p.type === "number" && "num", p.className)}
    />
  );
}

export function NativeSelect({
  className,
  children,
  ...p
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...p}
      className={cn(
        inputCls,
        "appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8",
        className,
      )}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23748091' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
      }}
    >
      {children}
    </select>
  );
}

export function Textarea(p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={cn(inputCls, "h-auto min-h-[72px] py-2", p.className)} />;
}

export function Progress({
  value,
  tone = "accent",
  className,
}: {
  value: number;
  tone?: "accent" | "success" | "warning" | "danger";
  className?: string;
}) {
  const bg = {
    accent: "bg-accent",
    success: "bg-success",
    warning: "bg-warning",
    danger: "bg-danger",
  }[tone];
  return (
    <div className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full transition-all", bg)}
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

export function SectionTitle({
  children,
  action,
}: {
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-2 mt-6 flex items-center justify-between first:mt-0">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {children}
      </h2>
      {action}
    </div>
  );
}

/** Table that turns into stacked cards on phones. */
export function DataTable<T>({
  rows,
  cols,
  rowKey,
  onRow,
  empty,
  mobile,
  tableFrom = "wide",
  className,
}: {
  rows: T[];
  cols: {
    key: string;
    head: React.ReactNode;
    cell: (r: T) => React.ReactNode;
    align?: "right" | "left" | "center";
    className?: string;
  }[];
  rowKey: (r: T) => string;
  onRow?: (r: T) => void;
  empty?: React.ReactNode;
  /** Card layout, used while there is too little room for the table. */
  mobile?: (r: T) => React.ReactNode;
  tableFrom?: "medium" | "wide";
  className?: string;
}) {
  if (!rows.length)
    return <>{empty ?? <Empty title="Nothing to show" hint="Try changing the filters." />}</>;
  return (
    <div className="@container">
      {mobile && (
        <div className={cn("divide-y", tableFrom === "wide" ? "@4xl:hidden" : "@2xl:hidden")}>
          {rows.map((r) => (
            <div
              key={rowKey(r)}
              className={cn("px-4 py-3", onRow && "cursor-pointer active:bg-muted")}
              onClick={onRow ? () => onRow(r) : undefined}
            >
              {mobile(r)}
            </div>
          ))}
        </div>
      )}
      <div
        className={cn(
          "overflow-x-auto",
          mobile && (tableFrom === "wide" ? "hidden @4xl:block" : "hidden @2xl:block"),
          className,
        )}
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              {cols.map((c) => (
                <th
                  key={c.key}
                  className={cn(
                    "whitespace-nowrap px-3 py-2 @5xl:px-4 font-medium",
                    c.align === "right" && "text-right",
                    c.align === "center" && "text-center",
                    c.className,
                  )}
                >
                  {c.head}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr
                key={rowKey(r)}
                className={cn("hover:bg-muted/40", onRow && "cursor-pointer")}
                onClick={onRow ? () => onRow(r) : undefined}
              >
                {cols.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      "whitespace-nowrap px-3 py-2.5 @5xl:px-4",
                      c.align === "right" && "num text-right",
                      c.align === "center" && "text-center",
                      c.className,
                    )}
                  >
                    {c.cell(r)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
