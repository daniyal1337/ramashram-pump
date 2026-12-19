"use client";

import * as React from "react";
import Link from "next/link";
import { CheckCircle2, ClipboardCheck, Edit3, FlaskConical, Lock, Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import {
  caAccount,
  casInShift,
  dayTotals,
  drawerSummary,
  employeeName,
  shiftRows,
  todayExpenses,
  type NozzleRow,
} from "@/lib/domain/selectors";
import { TODAY } from "@/data/mock";
import { formatClock, formatINR, formatL, formatMeter } from "@/lib/format";
import {
  Card,
  CardHead,
  DataTable,
  FuelTag,
  Input,
  KV,
  PageHeader,
  Pill,
  Segmented,
  Stat,
} from "@/components/shared/kit";
import { ShiftSwitch } from "@/components/layout/AppShell";
import { StockReceiptSheet } from "@/features/stock/StockReceiptSheet";
import { CorrectReadingSheet, TestingSheet } from "@/features/sales/SalesSheets";
import { Button } from "@/components/ui/button";

type Tab = "meters" | "ca" | "testing" | "cashier" | "closing";

export function SalesView() {
  const s = useApp();
  const [tab, setTab] = React.useState<Tab>("meters");
  const tabsRef = React.useRef<HTMLDivElement>(null);
  const showMeters = () => {
    setTab("meters");
    requestAnimationFrame(() => tabsRef.current?.scrollIntoView({ behavior: "smooth" }));
  };
  const [stockOpen, setStockOpen] = React.useState(false);
  const [testOpen, setTestOpen] = React.useState(false);
  const [correcting, setCorrecting] = React.useState<{
    nozzleId: string;
    opening: number;
    closing: number | null;
  } | null>(null);

  const shift = s.currentShift;
  const rows = shiftRows(s, shift);
  const activeRows = rows.filter(
    (r) => s.pumps.find((p) => p.id === r.nozzle.pump)?.status === "active",
  );
  const enteredCount = activeRows.filter((r) => r.closing != null).length;
  const confirmedCount = activeRows.filter((r) => r.confirmed).length;
  const shiftTotals = dayTotals(s, shift);
  const fullTotals = dayTotals(s);
  const drawer = drawerSummary(s);
  const shiftCas = casInShift(s, shift);
  const caAccounts = shiftCas.map((id) => caAccount(s, id, shift));

  // 6-step workflow matching Version 1 PDF
  const steps = [
    {
      n: 1,
      label: "Add Stock",
      done: s.purchases.some((p) => p.date === TODAY),
      onClick: () => setStockOpen(true),
    },
    {
      n: 2,
      label: "Assign CA",
      done: s.assignments.filter((a) => a.shift === shift).length >= 8,
      to: "/assign",
    },
    { n: 3, label: "Cash Deposit", done: s.deposits.some((d) => d.shift === shift), to: "/cash" },
    {
      n: 4,
      label: "Closing Sale",
      done: enteredCount === activeRows.length && activeRows.length > 0,
    },
    {
      n: 5,
      label: "Confirm Meters",
      done: confirmedCount === activeRows.length && activeRows.length > 0,
    },
    { n: 6, label: "Generate Report", done: s.dayClose.closed, to: "/reports" },
  ];

  const saveClosing = (row: NozzleRow, input: HTMLInputElement) => {
    const raw = input.value.trim();
    const value = raw === "" ? null : Number(raw);
    if (value === row.closing) return;
    const result = s.setClosing(row.nozzle.id, shift, value);
    if (!result.ok) {
      toast.error(result.error);
      input.value = String(row.closing ?? "");
    }
  };

  const confirmAllEntered = () => {
    let count = 0;
    for (const r of activeRows) {
      if (r.closing != null && r.closing >= r.opening && !r.confirmed) {
        s.confirmReading(r.nozzle.id, shift, true);
        count++;
      }
    }
    toast.success(
      count
        ? `Confirmed ${count} meter readings for Shift ${shift}`
        : "No unconfirmed readings with closing values.",
    );
  };

  const pendingDeposits = s.deposits.filter((d) => d.status === "pending").length;
  const checklist = [
    {
      label: "Active meters entered & confirmed",
      ok: confirmedCount === activeRows.length,
      detail: `${confirmedCount}/${activeRows.length} confirmed in Shift ${shift}`,
    },
    {
      label: "CA cash deposits settled / tracked",
      ok: pendingDeposits === 0,
      detail: pendingDeposits
        ? `${pendingDeposits} deposits awaiting confirmation`
        : "All recorded deposits confirmed",
    },
    {
      label: "Cash drawer reconciled",
      ok: drawer.physical != null,
      detail:
        drawer.physical == null
          ? "Record physical cash in Cash Drawer"
          : `Diff ${formatINR(drawer.diff ?? 0)}`,
    },
    {
      label: "Fuel testing entries logged",
      ok: s.testing.length > 0,
      detail: `${s.testing.length} entries (${formatL(fullTotals.testing)})`,
    },
    { label: "Credit sales verified", ok: true, detail: formatINR(fullTotals.credit) },
    { label: "Daily expenses recorded", ok: true, detail: formatINR(todayExpenses(s)) },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Day Sales Management"
        subtitle="6-step daily closing workflow · Meter readings · CA accounting · Cashier settlement"
        actions={
          <>
            <ShiftSwitch />
            <Button variant="outline" size="sm" onClick={() => setTestOpen(true)}>
              <FlaskConical className="mr-1.5 size-4" /> Add Testing
            </Button>
          </>
        }
      />

      {/* 6-Step Workflow Stepper */}
      <Card className="p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          {steps.map((st) => {
            const body = (
              <div
                className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${st.done ? "border-success/40 bg-success-soft/60" : "border-border bg-card hover:bg-muted/50"}`}
              >
                <span
                  className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-bold ${st.done ? "bg-success text-success-foreground" : "bg-muted text-muted-foreground"}`}
                >
                  {st.done ? "✓" : st.n}
                </span>
                <div className="min-w-0">
                  <div className="truncate text-xs font-semibold text-foreground">{st.label}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {st.done ? "Completed" : "Pending"}
                  </div>
                </div>
              </div>
            );
            return st.to ? (
              <Link key={st.n} href={st.to}>
                {body}
              </Link>
            ) : (
              <button key={st.n} type="button" onClick={showMeters}>
                {body}
              </button>
            );
          })}
        </div>
      </Card>

      {/* Shift KPIs */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label={`Shift ${shift} Sales`}
          value={formatINR(shiftTotals.amount)}
          sub={formatL(shiftTotals.totalLitres, 1)}
          tone="success"
        />
        <Stat
          label="Meters Confirmed"
          value={`${confirmedCount} / ${activeRows.length}`}
          sub={`${enteredCount} entered`}
          tone={confirmedCount === activeRows.length ? "success" : "warning"}
        />
        <Stat
          label="UPI + Card + Credit"
          value={formatINR(shiftTotals.upi + shiftTotals.card + shiftTotals.credit)}
          sub={`Cash expected ${formatINR(shiftTotals.cash)}`}
          tone="accent"
        />
        <Stat
          label="Testing Deducted"
          value={formatL(shiftTotals.testing, 1)}
          sub={`${s.testing.filter((t) => t.shift === shift).length} test entries`}
        />
      </div>

      <div ref={tabsRef} className="scroll-mt-20">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "meters", label: "Meter Closing (24)" },
            { value: "ca", label: "CA Sales & Accounting" },
            { value: "testing", label: "Testing" },
            { value: "cashier", label: "Cashier Accounting" },
            { value: "closing", label: "Final Confirmation" },
          ]}
        />
      </div>

      {tab === "meters" && (
        <Card>
          <CardHead
            title={`Meter Closing · Shift ${shift}`}
            subtitle="Gross = Closing − Opening · Net = Gross − Testing · Check to confirm each nozzle"
            action={
              <Button size="sm" variant="secondary" onClick={confirmAllEntered}>
                <CheckCircle2 className="mr-1.5 size-4" /> Confirm Entered
              </Button>
            }
          />
          <DataTable
            rows={rows}
            rowKey={(r) => r.nozzle.id}
            mobile={(r) => (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold">{r.nozzle.id}</span>
                    <FuelTag fuel={r.nozzle.fuel} />
                    <span className="text-xs text-muted-foreground">{employeeName(s, r.caId)}</span>
                  </div>
                  <label className="flex items-center gap-1.5 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={r.confirmed}
                      disabled={r.closing == null}
                      onChange={(e) => s.confirmReading(r.nozzle.id, shift, e.target.checked)}
                    />
                    Confirm
                  </label>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-muted-foreground">Opening</div>
                    <div className="num font-medium">{formatMeter(r.opening)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Closing</div>
                    <Input
                      key={`${shift}-${r.closing}`}
                      type="number"
                      step="0.01"
                      className="h-8 text-xs"
                      defaultValue={r.closing ?? ""}
                      placeholder="Enter closing"
                      onBlur={(e) => saveClosing(r, e.target)}
                    />
                  </div>
                </div>
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <span>
                    Net: <b className="num text-foreground">{formatL(r.net, 2)}</b> (Test{" "}
                    {r.testing}L)
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="num font-semibold text-success">{formatINR(r.amount)}</span>
                    <button
                      type="button"
                      title="Authorized correction"
                      aria-label={`Correct ${r.nozzle.id} reading`}
                      className="-my-2 -mr-2 grid size-8 place-items-center"
                      onClick={() =>
                        setCorrecting({
                          nozzleId: r.nozzle.id,
                          opening: r.opening,
                          closing: r.closing,
                        })
                      }
                    >
                      <Edit3 className="size-3.5" />
                    </button>
                  </span>
                </div>
              </div>
            )}
            cols={[
              {
                key: "n",
                head: "Nozzle",
                cell: (r) => <span className="font-semibold">{r.nozzle.id}</span>,
              },
              { key: "f", head: "Fuel", cell: (r) => <FuelTag fuel={r.nozzle.fuel} /> },
              { key: "ca", head: "CA", cell: (r) => employeeName(s, r.caId) },
              { key: "op", head: "Opening", align: "right", cell: (r) => formatMeter(r.opening) },
              {
                key: "cl",
                head: "Closing Meter",
                align: "right",
                cell: (r) => (
                  <Input
                    key={`${r.nozzle.id}-${shift}-${r.closing}`}
                    type="number"
                    step="0.01"
                    defaultValue={r.closing ?? ""}
                    placeholder="—"
                    className="ml-auto h-8 w-32 text-right text-xs"
                    onBlur={(e) => saveClosing(r, e.target)}
                  />
                ),
              },
              { key: "gr", head: "Gross (L)", align: "right", cell: (r) => formatL(r.gross, 2) },
              {
                key: "ts",
                head: "Test",
                align: "right",
                cell: (r) => (r.testing ? `${r.testing} L` : "—"),
              },
              {
                key: "nt",
                head: "Net (L)",
                align: "right",
                cell: (r) => <b>{formatL(r.net, 2)}</b>,
              },
              {
                key: "amt",
                head: "Amount",
                align: "right",
                cell: (r) => (
                  <span className="font-semibold text-success">{formatINR(r.amount)}</span>
                ),
              },
              {
                key: "cf",
                head: "Confirm",
                align: "center",
                cell: (r) => (
                  <div className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      aria-label={`Confirm ${r.nozzle.id}`}
                      checked={r.confirmed}
                      disabled={r.closing == null}
                      onChange={(e) => s.confirmReading(r.nozzle.id, shift, e.target.checked)}
                    />
                    <button
                      type="button"
                      title="Authorized correction"
                      className="text-muted-foreground hover:text-foreground"
                      onClick={() =>
                        setCorrecting({
                          nozzleId: r.nozzle.id,
                          opening: r.opening,
                          closing: r.closing,
                        })
                      }
                    >
                      <Edit3 className="size-3.5" />
                    </button>
                  </div>
                ),
              },
            ]}
          />
          {s.audit.length > 0 && (
            <div className="border-t bg-muted/30 px-4 py-3">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Reading Correction Audit Log
              </div>
              <div className="space-y-1 text-xs">
                {s.audit.slice(0, 5).map((a) => (
                  <div key={a.id} className="flex flex-wrap justify-between gap-2">
                    <span>
                      <b>{a.nozzleId}</b> S{a.shift} ({a.field}): {a.oldValue ?? "—"} →{" "}
                      <b>{a.newValue}</b> · {a.reason}
                    </span>
                    <span className="text-muted-foreground">
                      {a.by} · {formatClock(a.time.slice(11, 16))}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>
      )}

      {tab === "ca" && (
        <Card>
          <CardHead
            title={`CA Sales & Accounting · Shift ${shift}`}
            subtitle="Edit UPI / Card collections inline; cash expected and balance pending auto-update"
          />
          <DataTable
            rows={caAccounts}
            rowKey={(a) => a.caId}
            cols={[
              {
                key: "ca",
                head: "CA",
                cell: (a) => <span className="font-semibold">{employeeName(s, a.caId)}</span>,
              },
              { key: "l", head: "Litres", align: "right", cell: (a) => formatL(a.litres, 1) },
              {
                key: "s",
                head: "Total Sale",
                align: "right",
                cell: (a) => <b>{formatINR(a.sale)}</b>,
              },
              {
                key: "u",
                head: "UPI (₹)",
                align: "right",
                cell: (a) => (
                  <Input
                    type="number"
                    min="0"
                    className="ml-auto h-8 w-24 text-right text-xs"
                    key={`${shift}-${a.upi}`}
                    defaultValue={a.upi}
                    onBlur={(e) =>
                      s.setCollection(a.caId, shift, {
                        upi: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                ),
              },
              {
                key: "c",
                head: "Card (₹)",
                align: "right",
                cell: (a) => (
                  <Input
                    type="number"
                    min="0"
                    className="ml-auto h-8 w-24 text-right text-xs"
                    key={`${shift}-${a.card}`}
                    defaultValue={a.card}
                    onBlur={(e) =>
                      s.setCollection(a.caId, shift, {
                        card: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                  />
                ),
              },
              { key: "cr", head: "Credit", align: "right", cell: (a) => formatINR(a.credit) },
              {
                key: "dp",
                head: "Deposited",
                align: "right",
                cell: (a) => <span className="text-success">{formatINR(a.deposited)}</span>,
              },
              {
                key: "bal",
                head: "Balance",
                align: "right",
                cell: (a) => (
                  <Pill tone={a.balance > 50 ? "danger" : a.balance < -50 ? "warning" : "success"}>
                    {Math.round(a.balance) > 0
                      ? `Due ${formatINR(a.balance)}`
                      : Math.round(a.balance) < 0
                        ? `Excess ${formatINR(-a.balance)}`
                        : "Settled"}
                  </Pill>
                ),
              },
            ]}
          />
        </Card>
      )}

      {tab === "testing" && (
        <Card>
          <CardHead
            title="Fuel Testing Entries"
            subtitle="Testing litres are subtracted from gross sales and accounted in tank stock"
            action={
              <Button size="sm" onClick={() => setTestOpen(true)}>
                <Plus className="mr-1 size-4" /> Add Testing
              </Button>
            }
          />
          <DataTable
            rows={s.testing}
            rowKey={(t) => t.id}
            cols={[
              { key: "sh", head: "Shift", cell: (t) => <Pill tone="primary">S{t.shift}</Pill> },
              {
                key: "n",
                head: "Nozzle",
                cell: (t) => <span className="font-semibold">{t.nozzleId}</span>,
              },
              { key: "ca", head: "CA", cell: (t) => employeeName(s, t.caId) },
              { key: "q", head: "Qty", align: "right", cell: (t) => formatL(t.qty, 1) },
              { key: "r", head: "Reason", cell: (t) => t.reason },
              { key: "au", head: "Authorized By", cell: (t) => t.authorizedBy },
            ]}
          />
        </Card>
      )}

      {tab === "cashier" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">Cashier Settlement Summary (Today)</h2>
            <div className="divide-y">
              <KV
                label="Total Fuel Sales (All Shifts)"
                value={formatINR(fullTotals.amount)}
                strong
              />
              <KV label="UPI Collections" value={formatINR(fullTotals.upi)} />
              <KV label="Card Collections" value={formatINR(fullTotals.card)} />
              <KV label="Credit Sales" value={formatINR(fullTotals.credit)} />
              <KV label="Cash Received from CAs (Confirmed)" value={formatINR(drawer.caCash)} />
              <KV label="Cash Expenses Paid" value={formatINR(-drawer.expenses)} />
              <KV label="Bank Deposits" value={formatINR(-drawer.bank)} />
              <KV label="Expected Cash Drawer Balance" value={formatINR(drawer.expected)} strong />
            </div>
          </Card>
          <Card className="p-4">
            <h2 className="mb-2 text-sm font-semibold">
              Pending CA Settlements &amp; Shortage/Excess
            </h2>
            <div className="divide-y">
              <KV label="Pending Deposit Approvals" value={`${pendingDeposits} deposits`} />
              <KV
                label="Physical Cash Counted"
                value={drawer.physical == null ? "Not counted" : formatINR(drawer.physical)}
              />
              <KV
                label="Cash Drawer Shortage / Excess"
                strong
                value={
                  drawer.diff == null ? (
                    "Count cash in Cash module"
                  ) : (
                    <Pill tone={drawer.diff < 0 ? "danger" : "success"}>
                      {drawer.diff >= 0 ? `+${formatINR(drawer.diff)}` : formatINR(drawer.diff)}
                    </Pill>
                  )
                }
              />
            </div>
            <div className="mt-4 flex gap-2">
              <Button variant="outline" asChild className="flex-1">
                <Link href="/cash">Open Cash Drawer</Link>
              </Button>
              <Button asChild className="flex-1">
                <Link href="/more">All Modules</Link>
              </Button>
            </div>
          </Card>
        </div>
      )}

      {tab === "closing" && (
        <Card className="p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-4">
            <div>
              <h2 className="text-base font-semibold">Final Day Closing Confirmation</h2>
              <p className="text-xs text-muted-foreground">
                Review operational checklist before locking today&apos;s closing summary.
              </p>
            </div>
            {s.dayClose.closed ? (
              <Pill tone="success" dot>
                Day Closed by {s.dayClose.closedBy}
              </Pill>
            ) : (
              <Pill tone="warning" dot>
                Day Open
              </Pill>
            )}
          </div>
          <div className="my-4 divide-y">
            {checklist.map((item) => (
              <div
                key={item.label}
                className="flex items-center justify-between gap-3 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  <ClipboardCheck
                    className={`size-4 ${item.ok ? "text-success" : "text-warning-foreground"}`}
                  />
                  <span>{item.label}</span>
                </div>
                <Pill tone={item.ok ? "success" : "warning"}>{item.detail}</Pill>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" asChild>
              <Link href="/more">All Modules</Link>
            </Button>
            <Button
              disabled={s.dayClose.closed}
              onClick={() => {
                const result = s.closeDay(roleName(s.role));
                if (result.ok)
                  toast.success("Day closing confirmed and closing summary generated!");
                else toast.error(result.error);
              }}
            >
              <Lock className="mr-1.5 size-4" />{" "}
              {s.dayClose.closed ? "Day Already Closed" : "Confirm Day Closing"}
            </Button>
          </div>
        </Card>
      )}

      <StockReceiptSheet open={stockOpen} onOpenChange={setStockOpen} />
      <TestingSheet open={testOpen} onOpenChange={setTestOpen} shift={shift} />
      {correcting && (
        <CorrectReadingSheet
          open={Boolean(correcting)}
          onOpenChange={(o) => !o && setCorrecting(null)}
          nozzleId={correcting.nozzleId}
          shift={shift}
          currentOpening={correcting.opening}
          currentClosing={correcting.closing}
        />
      )}
    </div>
  );
}
