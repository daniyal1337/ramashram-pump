"use client";

import * as React from "react";
import { Copy, MessageCircle, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { addDays, daysBetween, formatDate, formatINR } from "@/lib/format";
import { employeeName } from "@/lib/domain/selectors";
import type { CreditCustomer } from "@/data/types";
import { FormSheet } from "@/components/shared/FormSheet";
import { Field, Input, Segmented } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { buildStatement, type Statement } from "@/features/credit/statement";
import { printSlip } from "@/lib/print-slip";

type Period = "7" | "30" | "month" | "custom";

const FUEL_NAME = { MS: "Petrol (MS)", XP95: "XP95", HSD: "Diesel (HSD)" } as const;

// Slip colours are fixed (not theme tokens) so it looks the same in dark mode, print and PDF.
const C = {
  ink: "#0f172a",
  sub: "#64748b",
  line: "#e2e8f0",
  soft: "#f8fafc",
  brand: "#1e3a8a",
  brandSoft: "#eff6ff",
  red: "#b91c1c",
  redSoft: "#fef2f2",
  green: "#15803d",
};

const money = (n: number) => formatINR(n, { decimals: true });

/** The printable account-statement slip. Inline styles only, so it prints from a bare window. */
export function StatementSlip({ st }: { st: Statement }) {
  const s = useApp();
  const biz = s.settings;
  const c = st.customer;
  const overLimit = st.closing > c.limit;
  const cell: React.CSSProperties = {
    padding: "8px 10px",
    borderBottom: `1px solid ${C.line}`,
    verticalAlign: "top",
  };
  const num: React.CSSProperties = {
    ...cell,
    textAlign: "right",
    fontVariantNumeric: "tabular-nums",
    whiteSpace: "nowrap",
  };
  const th: React.CSSProperties = {
    padding: "8px 10px",
    textAlign: "left",
    fontSize: 10,
    fontWeight: 600,
    letterSpacing: 0.4,
    textTransform: "uppercase",
    color: C.sub,
    background: C.soft,
    borderBottom: `1px solid ${C.line}`,
  };

  return (
    <div
      style={{
        fontFamily: "Inter, 'Segoe UI', system-ui, sans-serif",
        color: C.ink,
        background: "#fff",
        fontSize: 12,
        lineHeight: 1.45,
        maxWidth: 760,
        margin: "0 auto",
        border: `1px solid ${C.line}`,
        borderRadius: 14,
        overflow: "hidden",
      }}
    >
      {/* Header band */}
      <div
        style={{
          background: C.brand,
          color: "#fff",
          padding: "18px 22px",
          display: "flex",
          justifyContent: "space-between",
          gap: 16,
          flexWrap: "wrap",
        }}
      >
        <div>
          <div style={{ fontSize: 18, fontWeight: 700, letterSpacing: 0.2 }}>{biz.name}</div>
          <div style={{ opacity: 0.85, marginTop: 2 }}>{biz.address}</div>
          <div style={{ opacity: 0.85 }}>
            {biz.phone} · GSTIN {biz.gstin}
          </div>
        </div>
        <div style={{ textAlign: "right" }}>
          <div
            style={{
              fontSize: 10,
              letterSpacing: 1.5,
              textTransform: "uppercase",
              opacity: 0.8,
            }}
          >
            Account Statement
          </div>
          <div style={{ fontSize: 13, fontWeight: 600, marginTop: 2 }}>
            {formatDate(st.from)} – {formatDate(st.to)}
          </div>
          <div style={{ opacity: 0.8, marginTop: 2 }}>Issued {formatDate(TODAY)}</div>
        </div>
      </div>

      <div style={{ padding: "18px 22px" }}>
        {/* Party + due */}
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 260px" }}>
            <div
              style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 1 }}
            >
              Statement for
            </div>
            <div style={{ fontSize: 15, fontWeight: 700, marginTop: 2 }}>{c.name}</div>
            <div style={{ color: C.sub }}>
              {c.contactPerson} · {c.phone}
            </div>
            {c.address && <div style={{ color: C.sub }}>{c.address}</div>}
            {c.vehicles.length > 0 && (
              <div style={{ color: C.sub, marginTop: 2 }}>Vehicles: {c.vehicles.join(", ")}</div>
            )}
          </div>
          <div
            style={{
              flex: "0 1 220px",
              background: st.closing > 0 ? C.redSoft : C.soft,
              border: `1px solid ${st.closing > 0 ? "#fecaca" : C.line}`,
              borderRadius: 12,
              padding: "12px 14px",
            }}
          >
            <div
              style={{ fontSize: 10, color: C.sub, textTransform: "uppercase", letterSpacing: 1 }}
            >
              {st.closing > 0
                ? "Total Pending Due"
                : st.closing < 0
                  ? "Advance with us"
                  : "Account"}
            </div>
            <div
              style={{
                fontSize: 22,
                fontWeight: 800,
                color: st.closing > 0 ? C.red : C.green,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {st.closing === 0 ? "Settled" : money(Math.abs(st.closing))}
            </div>
            {st.dueSince && (
              <div style={{ color: C.sub, fontSize: 11 }}>
                Pending since {formatDate(st.dueSince)} ({daysBetween(st.dueSince, TODAY)} days)
              </div>
            )}
            <div style={{ color: overLimit ? C.red : C.sub, fontSize: 11 }}>
              Credit limit {formatINR(c.limit)}
              {overLimit ? " · exceeded" : ""}
            </div>
          </div>
        </div>

        {/* Summary tiles */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
            marginTop: 16,
            border: `1px solid ${C.line}`,
            borderRadius: 12,
            overflow: "hidden",
          }}
        >
          {[
            ["Opening Balance", money(st.opening), C.ink],
            ["Fuel on Credit (+)", money(st.purchases), C.red],
            ["Payments (−)", money(st.payments), C.green],
            ["Closing Balance", money(st.closing), C.brand],
          ].map(([label, value, color], i) => (
            <div
              key={label}
              style={{
                padding: "10px 12px",
                borderLeft: i ? `1px solid ${C.line}` : undefined,
                background: i === 3 ? C.brandSoft : "#fff",
              }}
            >
              <div style={{ fontSize: 10, color: C.sub }}>{label}</div>
              <div
                style={{
                  fontSize: 14,
                  fontWeight: 700,
                  color,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {value}
              </div>
            </div>
          ))}
        </div>

        {/* Ledger */}
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
            marginTop: 16,
            border: `1px solid ${C.line}`,
          }}
        >
          <thead>
            <tr>
              <th style={th}>#</th>
              <th style={th}>Date</th>
              <th style={th}>Particulars</th>
              <th style={{ ...th, textAlign: "right" }}>Qty × Rate</th>
              <th style={{ ...th, textAlign: "right" }}>Debit</th>
              <th style={{ ...th, textAlign: "right" }}>Credit</th>
              <th style={{ ...th, textAlign: "right" }}>Balance</th>
            </tr>
          </thead>
          <tbody>
            <tr style={{ background: C.soft }}>
              <td style={cell} />
              <td style={cell}>{formatDate(st.from)}</td>
              <td style={{ ...cell, fontWeight: 600 }} colSpan={4}>
                Opening balance brought forward
              </td>
              <td style={{ ...num, fontWeight: 600 }}>{money(st.opening)}</td>
            </tr>
            {st.rows.map((r, i) => {
              const t = r.txn;
              return (
                <tr key={t.id}>
                  <td style={{ ...cell, color: C.sub }}>{i + 1}</td>
                  <td style={{ ...cell, whiteSpace: "nowrap" }}>{formatDate(t.date)}</td>
                  <td style={cell}>
                    {t.kind === "purchase" ? (
                      <>
                        <div style={{ fontWeight: 600 }}>
                          {FUEL_NAME[t.fuel ?? "MS"]} · {t.vehicle || "—"}
                        </div>
                        <div style={{ color: C.sub, fontSize: 11 }}>
                          {t.shift ? `Shift ${t.shift}` : ""}
                          {t.caId ? ` · ${employeeName(s, t.caId)}` : ""}
                          {t.note ? ` · ${t.note}` : ""}
                        </div>
                      </>
                    ) : (
                      <>
                        <div style={{ fontWeight: 600, color: C.green }}>
                          Payment received · {t.method ?? "Cash"}
                        </div>
                        {(t.reference || t.note) && (
                          <div style={{ color: C.sub, fontSize: 11 }}>
                            {[t.reference, t.note].filter(Boolean).join(" · ")}
                          </div>
                        )}
                      </>
                    )}
                  </td>
                  <td style={{ ...num, color: C.sub }}>
                    {t.kind === "purchase" && t.litres
                      ? `${t.litres.toLocaleString("en-IN")} L × ${(t.rate ?? 0).toFixed(2)}`
                      : "—"}
                  </td>
                  <td style={{ ...num, color: r.debit ? C.red : C.sub }}>
                    {r.debit ? money(r.debit) : "—"}
                  </td>
                  <td style={{ ...num, color: r.credit ? C.green : C.sub }}>
                    {r.credit ? money(r.credit) : "—"}
                  </td>
                  <td style={{ ...num, fontWeight: 600 }}>{money(r.balance)}</td>
                </tr>
              );
            })}
            {st.rows.length === 0 && (
              <tr>
                <td style={{ ...cell, color: C.sub, textAlign: "center" }} colSpan={7}>
                  No transactions in this period
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr style={{ background: C.brandSoft, fontWeight: 700 }}>
              <td style={cell} colSpan={3}>
                Total · {st.rows.length} entr{st.rows.length === 1 ? "y" : "ies"}
              </td>
              <td style={num}>{st.litres ? `${st.litres.toLocaleString("en-IN")} L` : "—"}</td>
              <td style={{ ...num, color: C.red }}>{money(st.purchases)}</td>
              <td style={{ ...num, color: C.green }}>{money(st.payments)}</td>
              <td style={{ ...num, color: C.brand }}>{money(st.closing)}</td>
            </tr>
          </tfoot>
        </table>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            gap: 16,
            marginTop: 18,
            flexWrap: "wrap",
          }}
        >
          <div style={{ color: C.sub, fontSize: 11, maxWidth: 420 }}>
            {st.lastPayment
              ? `Last payment: ${money(st.lastPayment.amount)} on ${formatDate(st.lastPayment.date)}. `
              : "No payment recorded yet. "}
            {st.closing > 0
              ? `Kindly clear the pending amount of ${money(st.closing)} at the earliest.`
              : "Thank you for your business."}
            <div style={{ marginTop: 4 }}>
              Please report any discrepancy within 7 days. This is a computer-generated statement.
            </div>
          </div>
          <div style={{ textAlign: "center", minWidth: 160 }}>
            <div style={{ borderTop: `1px solid ${C.ink}`, paddingTop: 4, fontSize: 11 }}>
              For {biz.name}
            </div>
            <div style={{ color: C.sub, fontSize: 10 }}>Authorised Signatory</div>
          </div>
        </div>
      </div>
    </div>
  );
}

function shareText(st: Statement, bizName: string): string {
  const c = st.customer;
  const lines = [
    `*${bizName}*`,
    `Account Statement · ${c.name}`,
    `${formatDate(st.from)} – ${formatDate(st.to)}`,
    "",
    `Opening balance: ${money(st.opening)}`,
    `Fuel on credit: ${money(st.purchases)}`,
    `Payments received: ${money(st.payments)}`,
    `*Pending due: ${money(st.closing)}*`,
  ];
  const recent = st.rows.slice(-8);
  if (recent.length) {
    lines.push("", "Recent entries:");
    for (const r of recent) {
      const t = r.txn;
      lines.push(
        t.kind === "purchase"
          ? `• ${formatDate(t.date)} · ${t.fuel ?? ""} ${t.litres ?? ""} L · ${t.vehicle ?? ""} · +${money(r.debit)}`
          : `• ${formatDate(t.date)} · Payment (${t.method ?? "Cash"}) · −${money(r.credit)}`,
      );
    }
  }
  if (st.closing > 0) lines.push("", "Kindly clear the pending amount at the earliest. Thank you.");
  return lines.join("\n");
}

/** Sheet with period picker, slip preview and print / share actions. */
export function StatementSheet({
  customer,
  open,
  onOpenChange,
}: {
  customer: CreditCustomer | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const s = useApp();
  const [period, setPeriod] = React.useState<Period>("30");
  const [from, setFrom] = React.useState(addDays(TODAY, -30));
  const [to, setTo] = React.useState(TODAY);
  const slipRef = React.useRef<HTMLDivElement>(null);

  const range: [string, string] =
    period === "7"
      ? [addDays(TODAY, -6), TODAY]
      : period === "30"
        ? [addDays(TODAY, -29), TODAY]
        : period === "month"
          ? [`${TODAY.slice(0, 7)}-01`, TODAY]
          : [from <= to ? from : to, from <= to ? to : from];

  const st = customer ? buildStatement(customer, s.creditTxns, range[0], range[1]) : null;

  const print = () => {
    const html = slipRef.current?.innerHTML;
    if (!html || !customer) return;
    if (!printSlip(html, `Statement - ${customer.name}`))
      toast.error("Allow pop-ups to print or save the slip as PDF.");
  };

  const text = st ? shareText(st, s.settings.name) : "";
  const phone = customer?.phone.replace(/\D/g, "").slice(-10) ?? "";

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: `Statement · ${customer?.name}`, text });
        return;
      } catch {
        return; // user cancelled
      }
    }
    window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`, "_blank");
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      wide
      title="Account Statement Slip"
      description={customer ? `${customer.name} · recent history and pending dues` : undefined}
      footer={
        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-4">
          <Button variant="outline" onClick={print}>
            <Printer className="size-4" /> Print / PDF
          </Button>
          <Button
            variant="outline"
            onClick={() =>
              window.open(`https://wa.me/91${phone}?text=${encodeURIComponent(text)}`, "_blank")
            }
          >
            <MessageCircle className="size-4" /> WhatsApp
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              toast.success("Statement copied");
            }}
          >
            <Copy className="size-4" /> Copy
          </Button>
          <Button onClick={share}>
            <Share2 className="size-4" /> Share
          </Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Segmented
          size="sm"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "7", label: "Last 7 days" },
            { value: "30", label: "Last 30 days" },
            { value: "month", label: "This month" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {period === "custom" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <Input
                type="date"
                value={from}
                max={TODAY}
                onChange={(e) => setFrom(e.target.value)}
              />
            </Field>
            <Field label="To">
              <Input type="date" value={to} max={TODAY} onChange={(e) => setTo(e.target.value)} />
            </Field>
          </div>
        )}
        <div className="overflow-x-auto rounded-xl bg-muted/40 p-2">
          <div ref={slipRef} className="min-w-[620px]">
            {st && <StatementSlip st={st} />}
          </div>
        </div>
      </div>
    </FormSheet>
  );
}
