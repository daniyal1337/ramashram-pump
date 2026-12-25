"use client";

import * as React from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { addDays, formatDate, formatDayMonth, formatINR, formatL } from "@/lib/format";
import { employeeName } from "@/lib/domain/selectors";
import { Card, CardHead, DataTable, Empty, FuelTag, Input, Pill } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Day-wise udhar register: credit sales and payments for one date, plus a 7-day strip. */
export function DailyCreditRegister() {
  const s = useApp();
  const [date, setDate] = React.useState(TODAY);

  const dayTxns = s.creditTxns
    .filter((t) => t.date === date)
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === "purchase" ? -1 : 1));
  const sales = dayTxns.filter((t) => t.kind === "purchase");
  const pays = dayTxns.filter((t) => t.kind === "payment");
  const saleAmt = sales.reduce((a, t) => a + t.amount, 0);
  const payAmt = pays.reduce((a, t) => a + t.amount, 0);
  const litres = sales.reduce((a, t) => a + (t.litres ?? 0), 0);
  const parties = new Set(dayTxns.map((t) => t.customerId)).size;

  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(date > TODAY ? TODAY : date, i - 6);
    const tx = s.creditTxns.filter((t) => t.date === d);
    return {
      d,
      sale: tx.filter((t) => t.kind === "purchase").reduce((a, t) => a + t.amount, 0),
      pay: tx.filter((t) => t.kind === "payment").reduce((a, t) => a + t.amount, 0),
    };
  });

  const custName = (id: string) => s.customers.find((c) => c.id === id)?.name ?? "—";

  return (
    <Card>
      <CardHead
        title="Daily Udhar Register"
        subtitle={`${formatDate(date)}${date === TODAY ? " · Today" : ""} · credit sales and payments received`}
        action={
          <div className="flex items-center gap-1.5">
            <Button
              size="icon"
              variant="outline"
              aria-label="Previous day"
              onClick={() => setDate(addDays(date, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <Input
              type="date"
              className="h-9 w-40"
              value={date}
              max={TODAY}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
            <Button
              size="icon"
              variant="outline"
              aria-label="Next day"
              disabled={date >= TODAY}
              onClick={() => setDate(addDays(date, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        }
      />

      <div className="space-y-4 p-4">
        {/* Day totals */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            [
              "Udhar Given",
              formatINR(saleAmt),
              `${sales.length} sale${sales.length === 1 ? "" : "s"}`,
              "text-danger",
            ],
            ["Fuel on Credit", formatL(litres, 1), "All fuels", "text-primary"],
            [
              "Payments Received",
              formatINR(payAmt),
              `${pays.length} payment${pays.length === 1 ? "" : "s"}`,
              "text-success",
            ],
            [
              "Net Udhar (Day)",
              `${saleAmt - payAmt >= 0 ? "+" : "−"}${formatINR(Math.abs(saleAmt - payAmt))}`,
              `${parties} part${parties === 1 ? "y" : "ies"}`,
              saleAmt - payAmt > 0 ? "text-danger" : "text-success",
            ],
          ].map(([label, value, sub, cls]) => (
            <div key={label} className="rounded-xl border bg-card p-3">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className={cn("num mt-1 text-lg font-semibold", cls)}>{value}</div>
              <div className="text-[11px] text-muted-foreground">{sub}</div>
            </div>
          ))}
        </div>

        {/* Last 7 days */}
        <div className="grid grid-cols-7 gap-1.5">
          {week.map((w) => (
            <button
              key={w.d}
              type="button"
              onClick={() => setDate(w.d)}
              className={cn(
                "rounded-lg border px-1.5 py-2 text-center transition-colors hover:bg-muted",
                w.d === date && "border-primary bg-primary-soft",
              )}
            >
              <div className="text-[11px] font-medium">{formatDayMonth(w.d)}</div>
              <div className="num mt-0.5 truncate text-[11px] text-danger">
                {w.sale ? `+${formatINR(w.sale)}` : "—"}
              </div>
              <div className="num truncate text-[11px] text-success">
                {w.pay ? `−${formatINR(w.pay)}` : "—"}
              </div>
            </button>
          ))}
        </div>

        {dayTxns.length === 0 ? (
          <Empty title="No udhar entries on this day" hint="Pick another date above." />
        ) : (
          <DataTable
            rows={dayTxns}
            rowKey={(t) => t.id}
            cols={[
              {
                key: "party",
                head: "Party",
                cell: (t) => (
                  <Link href={`/credit/${t.customerId}`} className="font-medium hover:underline">
                    {custName(t.customerId)}
                  </Link>
                ),
              },
              {
                key: "type",
                head: "Type",
                cell: (t) => (
                  <Pill tone={t.kind === "payment" ? "success" : "warning"}>
                    {t.kind === "payment" ? "Payment" : "Udhar"}
                  </Pill>
                ),
              },
              {
                key: "det",
                head: "Details",
                cell: (t) =>
                  t.kind === "purchase" ? (
                    <span className="inline-flex items-center gap-1.5">
                      <FuelTag fuel={t.fuel ?? "MS"} /> {formatL(t.litres ?? 0, 1)} · {t.vehicle}
                    </span>
                  ) : (
                    `${t.method ?? "Cash"}${t.reference ? ` · ${t.reference}` : ""}`
                  ),
              },
              {
                key: "by",
                head: "Shift / CA",
                cell: (t) =>
                  t.kind === "purchase" ? `S${t.shift} · ${employeeName(s, t.caId)}` : "—",
              },
              {
                key: "amt",
                head: "Amount",
                align: "right",
                cell: (t) => (
                  <b className={t.kind === "payment" ? "text-success" : "text-danger"}>
                    {t.kind === "payment" ? "−" : "+"}
                    {formatINR(t.amount)}
                  </b>
                ),
              },
            ]}
            mobile={(t) => (
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold">{custName(t.customerId)}</div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    {t.kind === "purchase"
                      ? `${t.fuel} · ${formatL(t.litres ?? 0, 1)} · ${t.vehicle}`
                      : `Payment · ${t.method ?? "Cash"}`}
                  </div>
                </div>
                <b className={cn("num", t.kind === "payment" ? "text-success" : "text-danger")}>
                  {t.kind === "payment" ? "−" : "+"}
                  {formatINR(t.amount)}
                </b>
              </div>
            )}
          />
        )}
      </div>
    </Card>
  );
}
