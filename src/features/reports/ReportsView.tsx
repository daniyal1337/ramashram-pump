"use client";

import { CheckCircle2, Download, FileText, Printer } from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import {
  caAccount,
  casToday,
  customerBalance,
  dayTotals,
  drawerSummary,
  employeeName,
  tankToday,
  totalOutstanding,
} from "@/lib/domain/selectors";
import { TODAY } from "@/data/mock";
import { formatDate, formatINR, formatL, formatNum } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { PageHeader, Pill } from "@/components/shared/kit";

function download(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function ReportsView() {
  const s = useApp();
  const totals = dayTotals(s);
  const drawer = drawerSummary(s);
  const expenses = s.expenses.filter((e) => e.date === TODAY);
  const accounts = casToday(s).map((id) => caAccount(s, id));
  const exportCsv = () => {
    const rows = [
      ["Section", "Item", "Value"],
      ...s.tanks.map((t) => {
        const x = tankToday(s, t.id);
        return ["Stock", t.name, `${x.book} L`];
      }),
      ...accounts.map((a) => [
        "CA account",
        employeeName(s, a.caId),
        `${a.sale} sale; ${a.balance} pending`,
      ]),
      ...expenses.map((e) => ["Expense", e.description, e.amount]),
      ["Summary", "Total sales", totals.amount],
      ["Summary", "Outstanding credit", totalOutstanding(s)],
    ];
    const csv = rows
      .map((r) => r.map((v) => `"${String(v).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    download(`ramashram-daily-statement-${TODAY}.csv`, `\uFEFF${csv}`);
    toast.success("Daily statement CSV downloaded");
  };
  return (
    <div className="space-y-4">
      <div className="no-print">
        <PageHeader
          title="Reports & Daily Statement"
          subtitle={`Printable A4 operating statement · ${formatDate(TODAY)}`}
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" onClick={exportCsv}>
                <Download className="size-4" /> Export CSV
              </Button>
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="size-4" /> Print / Save PDF
              </Button>
              {!s.dayClose.closed ? (
                <Button
                  onClick={() => {
                    const result = s.closeDay(roleName(s.role));
                    if (result.ok) toast.success("Day closed and statement finalized");
                    else toast.error(result.error);
                  }}
                >
                  <CheckCircle2 className="size-4" /> Close Day
                </Button>
              ) : (
                <Pill tone="success">Day closed</Pill>
              )}
            </div>
          }
        />
      </div>
      <article className="print-page mx-auto max-w-[210mm] bg-paper p-4 text-paper-foreground shadow-card md:p-8">
        <header className="flex flex-col gap-3 border-b-2 sm:flex-row sm:items-start sm:justify-between border-primary pb-4">
          <div>
            <h1 className="text-2xl font-bold">{s.settings.name}</h1>
            <p className="mt-1 text-xs">
              {s.settings.address} · {s.settings.phone}
            </p>
            <p className="text-xs">
              GSTIN {s.settings.gstin} · Dealer {s.settings.dealerCode}
            </p>
          </div>
          <div className="shrink-0 sm:text-right">
            <div className="flex items-center gap-1.5 sm:justify-end text-sm font-semibold">
              <FileText className="size-4" />
              Daily Statement
            </div>
            <p className="mt-1 text-sm">{formatDate(TODAY)}</p>
            <p className="text-xs">
              {s.dayClose.closed ? `Closed by ${s.dayClose.closedBy}` : "Draft · day not closed"}
            </p>
          </div>
        </header>
        <section className="mt-5">
          <h2 className="report-heading">1. Sales Summary</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 print:grid-cols-4">
            {[
              ["Total Sale", formatINR(totals.amount)],
              ["Total Volume", formatL(totals.totalLitres, 1)],
              ["Cash Sale", formatINR(totals.cash)],
              ["Testing", formatL(totals.testing, 1)],
            ].map(([l, v]) => (
              <div key={l} className="rounded border p-2">
                <div className="text-[10px] uppercase">{l}</div>
                <div className="num mt-1 text-sm font-bold">{v}</div>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Fuel</th>
                  <th>Net Litres</th>
                  <th>Rate</th>
                  <th>Sale Value</th>
                </tr>
              </thead>
              <tbody>
                {(["MS", "XP95", "HSD"] as const).map((f) => (
                  <tr key={f}>
                    <td>
                      {f === "MS"
                        ? "MS · Regular Petrol"
                        : f === "HSD"
                          ? "HSD · Diesel"
                          : "XP95 Premium"}
                    </td>
                    <td>{formatNum(totals.litres[f], 2)}</td>
                    <td>{formatINR(s.prices[f], { decimals: true })}</td>
                    <td>{formatINR(totals.litres[f] * s.prices[f])}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4 print:grid-cols-4">
            {[
              ["Cash", totals.cash],
              ["UPI", totals.upi],
              ["Card", totals.card],
              ["Credit", totals.credit],
            ].map(([l, v]) => (
              <div key={String(l)} className="flex justify-between border-b py-1">
                <span>{l}</span>
                <b>{formatINR(Number(v))}</b>
              </div>
            ))}
          </div>
        </section>
        <section className="mt-5 page-break-inside-avoid">
          <h2 className="report-heading">2. Underground Tank Stock</h2>
          <div className="overflow-x-auto">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Tank</th>
                  <th>Opening</th>
                  <th>Received</th>
                  <th>Sold</th>
                  <th>Testing</th>
                  <th>Book Stock</th>
                  <th>Dip / Variation</th>
                </tr>
              </thead>
              <tbody>
                {s.tanks.map((t) => {
                  const x = tankToday(s, t.id);
                  return (
                    <tr key={t.id}>
                      <td>{t.name}</td>
                      <td>{formatNum(x.opening)}</td>
                      <td>{formatNum(x.received)}</td>
                      <td>{formatNum(x.sold, 1)}</td>
                      <td>{formatNum(x.testing, 1)}</td>
                      <td>
                        <b>{formatNum(x.book, 1)}</b>
                      </td>
                      <td>
                        {x.dip == null
                          ? "Not dipped"
                          : `${formatNum(x.dip)} / ${x.variation && x.variation > 0 ? "+" : ""}${formatNum(x.variation ?? 0)}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
        <section className="mt-5 page-break-inside-avoid">
          <h2 className="report-heading">3. CA Sales & Cash Accountability</h2>
          <div className="overflow-x-auto">
            <table className="report-table">
              <thead>
                <tr>
                  <th>Customer Attendant</th>
                  <th>Net Sale</th>
                  <th>UPI + Card</th>
                  <th>Credit</th>
                  <th>Cash Deposited</th>
                  <th>Balance</th>
                </tr>
              </thead>
              <tbody>
                {accounts.map((a) => (
                  <tr key={a.caId}>
                    <td>{employeeName(s, a.caId)}</td>
                    <td>{formatINR(a.sale)}</td>
                    <td>{formatINR(a.upi + a.card)}</td>
                    <td>{formatINR(a.credit)}</td>
                    <td>{formatINR(a.deposited)}</td>
                    <td>
                      <b>{formatINR(a.balance)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <div className="mt-5 grid gap-5 md:grid-cols-2 page-break-inside-avoid">
          <section className="min-w-0">
            <h2 className="report-heading">4. Cash Drawer</h2>
            <div className="overflow-x-auto">
              <table className="report-table">
                <tbody>
                  {[
                    ["Opening cash", drawer.opening],
                    ["Confirmed CA cash", drawer.caCash],
                    ["Cash added", drawer.added],
                    ["Withdrawn", -drawer.withdrawn],
                    ["Bank deposits", -drawer.bank],
                    ["Cash expenses", -drawer.expenses],
                    ["Transfers", -drawer.transfer],
                    ["Expected drawer cash", drawer.expected],
                    ["Physical cash", drawer.physical],
                  ].map(([l, v]) => (
                    <tr key={String(l)}>
                      <td>{l}</td>
                      <td className="text-right">
                        <b>{v == null ? "Not counted" : formatINR(Number(v))}</b>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="min-w-0">
            <h2 className="report-heading">5. Expenses & Credit</h2>
            <div className="overflow-x-auto">
              <table className="report-table">
                <tbody>
                  <tr>
                    <td>Today&apos;s expenses ({expenses.length})</td>
                    <td className="text-right">
                      <b>{formatINR(expenses.reduce((a, e) => a + e.amount, 0))}</b>
                    </td>
                  </tr>
                  <tr>
                    <td>Credit sales today</td>
                    <td className="text-right">
                      <b>{formatINR(totals.credit)}</b>
                    </td>
                  </tr>
                  <tr>
                    <td>Total customer outstanding</td>
                    <td className="text-right">
                      <b>{formatINR(totalOutstanding(s))}</b>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="mt-2 space-y-1 text-[10px]">
              {s.customers
                .filter((c) => customerBalance(s, c.id) > c.limit)
                .map((c) => (
                  <div key={c.id} className="flex justify-between">
                    <span>{c.name} · over limit</span>
                    <b>{formatINR(customerBalance(s, c.id))}</b>
                  </div>
                ))}
            </div>
          </section>
        </div>
        <footer className="mt-8 grid grid-cols-3 gap-8 border-t pt-4 text-center text-xs">
          <div className="border-t pt-2">Manager Signature</div>
          <div className="border-t pt-2">Cashier Signature</div>
          <div className="border-t pt-2">Owner Signature</div>
        </footer>
        <p className="mt-5 text-center text-[9px] opacity-60">
          Generated by Ramashram Petrol Pump Manager · Demonstration data
        </p>
      </article>
    </div>
  );
}
