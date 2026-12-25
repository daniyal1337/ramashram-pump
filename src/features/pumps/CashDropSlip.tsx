"use client";

import * as React from "react";
import { CheckCircle2, Copy, MessageCircle, Printer, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { employeeName } from "@/lib/domain/selectors";
import { DENOMINATIONS } from "@/lib/domain/calc";
import { formatDate, formatINR, formatTime } from "@/lib/format";
import { printSlip, rupeesInWords } from "@/lib/print-slip";
import type { CashDeposit } from "@/data/types";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";

const C = {
  ink: "#0f172a",
  sub: "#64748b",
  line: "#e2e8f0",
  soft: "#f8fafc",
  brand: "#1e3a8a",
  green: "#15803d",
  greenSoft: "#f0fdf4",
  amber: "#b45309",
};

const money = (n: number) => formatINR(n, { decimals: true });

/** Running total the CA had dropped in this shift up to and including this drop. */
function shiftTotalUpTo(all: CashDeposit[], d: CashDeposit): number {
  return all
    .filter((x) => x.caId === d.caId && x.shift === d.shift && x.dropNo && x.time <= d.time)
    .reduce((a, x) => a + x.amount, 0);
}

/** Receipt the CA keeps as proof of a mid-shift cash drop. Inline styles so it prints cleanly. */
export function CashDropSlip({ d }: { d: CashDeposit }) {
  const s = useApp();
  const biz = s.settings;
  const emp = s.employees.find((e) => e.id === d.caId);
  const notes = DENOMINATIONS.filter((k) => (d.denominations?.[k] ?? 0) > 0);
  const shiftTotal = shiftTotalUpTo(s.deposits, d);
  const shift = s.shifts.find((x) => x.id === d.shift);
  const label: React.CSSProperties = {
    fontSize: 10,
    color: C.sub,
    textTransform: "uppercase",
    letterSpacing: 0.8,
  };
  const row: React.CSSProperties = {
    display: "flex",
    justifyContent: "space-between",
    gap: 12,
    padding: "7px 0",
    borderBottom: `1px dashed ${C.line}`,
  };

  return (
    <div
      style={{
        fontFamily: "Inter, 'Segoe UI', system-ui, sans-serif",
        color: C.ink,
        background: "#fff",
        fontSize: 12,
        lineHeight: 1.45,
        maxWidth: 380,
        margin: "0 auto",
        border: `1px solid ${C.line}`,
        borderRadius: 14,
        overflow: "hidden",
      }}
    >
      <div
        style={{ background: C.brand, color: "#fff", padding: "14px 18px", textAlign: "center" }}
      >
        <div style={{ fontSize: 15, fontWeight: 700 }}>{biz.name}</div>
        <div style={{ opacity: 0.85, fontSize: 11 }}>{biz.address}</div>
        <div style={{ opacity: 0.85, fontSize: 11 }}>{biz.phone}</div>
        <div
          style={{
            display: "inline-block",
            marginTop: 8,
            padding: "3px 10px",
            borderRadius: 999,
            background: "rgba(255,255,255,0.15)",
            fontSize: 10,
            letterSpacing: 1.5,
            textTransform: "uppercase",
          }}
        >
          Cash Drop Receipt
        </div>
      </div>

      <div style={{ padding: "14px 18px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={label}>Receipt No.</div>
            <div
              style={{
                fontFamily: "ui-monospace, 'JetBrains Mono', monospace",
                fontSize: 15,
                fontWeight: 700,
                color: C.brand,
              }}
            >
              {d.dropNo ?? d.id}
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={label}>Date & Time</div>
            <div style={{ fontWeight: 600 }}>{formatDate(d.time.slice(0, 10))}</div>
            <div style={{ color: C.sub }}>{formatTime(d.time)}</div>
          </div>
        </div>

        <div
          style={{
            marginTop: 12,
            background: C.greenSoft,
            border: "1px solid #bbf7d0",
            borderRadius: 12,
            padding: "12px 14px",
            textAlign: "center",
          }}
        >
          <div style={{ ...label, color: C.green }}>Cash Received</div>
          <div
            style={{
              fontSize: 26,
              fontWeight: 800,
              color: C.green,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {money(d.amount)}
          </div>
          <div style={{ color: C.sub, fontSize: 11 }}>{rupeesInWords(d.amount)}</div>
        </div>

        <div style={{ marginTop: 10 }}>
          <div style={row}>
            <span style={{ color: C.sub }}>Customer Attendant</span>
            <b style={{ textAlign: "right" }}>
              {employeeName(s, d.caId)}
              {emp?.empId ? ` · ${emp.empId}` : ""}
            </b>
          </div>
          <div style={row}>
            <span style={{ color: C.sub }}>Shift</span>
            <b>{shift?.name ?? `Shift ${d.shift}`}</b>
          </div>
          {d.pump && (
            <div style={row}>
              <span style={{ color: C.sub }}>Pump / Nozzles</span>
              <b>
                Pump {d.pump}
                {d.side ? ` · ${d.side === "front" ? "Front (N1–N2)" : "Back (N3–N4)"}` : ""}
              </b>
            </div>
          )}
          <div style={row}>
            <span style={{ color: C.sub }}>Received by</span>
            <b>{d.cashier}</b>
          </div>
          <div style={row}>
            <span style={{ color: C.sub }}>Total dropped this shift</span>
            <b style={{ fontVariantNumeric: "tabular-nums" }}>{money(shiftTotal)}</b>
          </div>
          <div style={{ ...row, borderBottom: "none" }}>
            <span style={{ color: C.sub }}>Status</span>
            <b style={{ color: d.status === "confirmed" ? C.green : C.amber }}>
              {d.status === "confirmed" ? "Confirmed" : "Pending confirmation"}
            </b>
          </div>
        </div>

        {notes.length > 0 && (
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              marginTop: 8,
              border: `1px solid ${C.line}`,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <thead>
              <tr style={{ background: C.soft }}>
                {["Note", "Count", "Amount"].map((h, i) => (
                  <th
                    key={h}
                    style={{
                      padding: "6px 10px",
                      fontSize: 10,
                      color: C.sub,
                      textTransform: "uppercase",
                      textAlign: i ? "right" : "left",
                      borderBottom: `1px solid ${C.line}`,
                    }}
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {notes.map((k) => (
                <tr key={k}>
                  <td style={{ padding: "5px 10px" }}>₹{k}</td>
                  <td style={{ padding: "5px 10px", textAlign: "right" }}>
                    × {d.denominations?.[k]}
                  </td>
                  <td style={{ padding: "5px 10px", textAlign: "right" }}>
                    {formatINR(k * (d.denominations?.[k] ?? 0))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {d.remarks && (
          <div style={{ marginTop: 10, color: C.sub, fontSize: 11 }}>
            <b style={{ color: C.ink }}>Remarks:</b> {d.remarks}
          </div>
        )}

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 16,
            marginTop: 34,
            fontSize: 10,
            color: C.sub,
            textAlign: "center",
          }}
        >
          <div style={{ flex: 1, borderTop: `1px solid ${C.ink}`, paddingTop: 4 }}>
            CA Signature
          </div>
          <div style={{ flex: 1, borderTop: `1px solid ${C.ink}`, paddingTop: 4 }}>
            Received by ({d.cashier})
          </div>
        </div>

        <div
          style={{
            marginTop: 14,
            paddingTop: 10,
            borderTop: `1px dashed ${C.line}`,
            textAlign: "center",
            color: C.sub,
            fontSize: 10,
          }}
        >
          Keep this slip as proof of cash submitted. Quote receipt no. <b>{d.dropNo ?? d.id}</b> for
          any query.
        </div>
      </div>
    </div>
  );
}

function slipText(d: CashDeposit, caName: string, bizName: string): string {
  return [
    `*${bizName}*`,
    `Cash Drop Receipt · ${d.dropNo ?? d.id}`,
    `${formatDate(d.time.slice(0, 10))} ${formatTime(d.time)}`,
    "",
    `CA: ${caName}`,
    `Shift ${d.shift}${d.pump ? ` · Pump ${d.pump}${d.side ? ` ${d.side}` : ""}` : ""}`,
    `*Amount: ${money(d.amount)}*`,
    `Received by: ${d.cashier}`,
    d.remarks ? `Remarks: ${d.remarks}` : "",
  ]
    .filter((l, i, a) => l !== "" || a[i - 1] !== "")
    .join("\n");
}

/** Sheet showing a cash drop receipt with print and share actions. */
export function CashDropSlipSheet({
  deposit,
  onOpenChange,
  justSaved,
}: {
  deposit: CashDeposit | null;
  onOpenChange: (o: boolean) => void;
  justSaved?: boolean;
}) {
  const s = useApp();
  const ref = React.useRef<HTMLDivElement>(null);
  const emp = deposit ? s.employees.find((e) => e.id === deposit.caId) : undefined;
  const text = deposit ? slipText(deposit, employeeName(s, deposit.caId), s.settings.name) : "";
  const phone = emp?.phone?.replace(/\D/g, "").slice(-10) ?? "";
  const wa = () =>
    window.open(
      `https://wa.me/${phone ? `91${phone}` : ""}?text=${encodeURIComponent(text)}`,
      "_blank",
    );

  return (
    <FormSheet
      open={deposit !== null}
      onOpenChange={onOpenChange}
      title={justSaved ? "Cash Drop Saved · Receipt" : "Cash Drop Receipt"}
      description={
        deposit ? `${deposit.dropNo ?? deposit.id} · ${employeeName(s, deposit.caId)}` : undefined
      }
      footer={
        <div className="grid w-full grid-cols-2 gap-2">
          <Button
            variant="outline"
            onClick={() => {
              const html = ref.current?.innerHTML;
              if (
                html &&
                deposit &&
                !printSlip(html, `Cash Drop ${deposit.dropNo ?? deposit.id}`, "A5")
              )
                toast.error("Allow pop-ups to print or save the slip as PDF.");
            }}
          >
            <Printer className="size-4" /> Print / PDF
          </Button>
          <Button variant="outline" onClick={wa}>
            <MessageCircle className="size-4" /> WhatsApp CA
          </Button>
          <Button
            variant="outline"
            onClick={async () => {
              await navigator.clipboard.writeText(text);
              toast.success("Receipt copied");
            }}
          >
            <Copy className="size-4" /> Copy
          </Button>
          <Button
            onClick={async () => {
              if (navigator.share) {
                try {
                  await navigator.share({ title: `Cash Drop ${deposit?.dropNo}`, text });
                } catch {
                  /* cancelled */
                }
              } else wa();
            }}
          >
            <Share2 className="size-4" /> Share
          </Button>
        </div>
      }
    >
      {justSaved && deposit && (
        <div className="mb-3 flex items-center gap-2 rounded-lg bg-success-soft px-3 py-2 text-xs text-success">
          <CheckCircle2 className="size-4" />
          {formatINR(deposit.amount)} received. Give this receipt to the CA as proof.
        </div>
      )}
      <div ref={ref}>{deposit && <CashDropSlip d={deposit} />}</div>
    </FormSheet>
  );
}
