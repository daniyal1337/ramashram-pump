"use client";

import * as React from "react";
import { ChevronLeft, ChevronRight, Download, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { employeeName } from "@/lib/domain/selectors";
import {
  CHANNELS,
  CHANNEL_LABEL,
  digitalCsv,
  periodRange,
  shiftAnchor,
  summarizeDigital,
  type Period,
} from "@/lib/domain/digital";
import { formatDate, formatINR, formatWeekday, istNow } from "@/lib/format";
import type { DigitalChannel, ShiftId } from "@/data/types";
import {
  Card,
  CardHead,
  DataTable,
  Field,
  Input,
  NativeSelect,
  PageHeader,
  Pill,
  Segmented,
  Stat,
} from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const CHANNEL_TONE: Record<DigitalChannel, "primary" | "accent" | "success" | "warning"> = {
  paytm: "primary",
  xtraPower: "warning",
  pinelabs: "accent",
  misc: "success",
};

function downloadCsv(filename: string, csv: string) {
  const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const pct = (v: number, total: number) => (total ? `${Math.round((v / total) * 100)}%` : "0%");

export function DigitalPaymentsView() {
  const s = useApp();
  const [period, setPeriod] = React.useState<Period>("daily");
  const [anchor, setAnchor] = React.useState(TODAY);
  const [channel, setChannel] = React.useState<"all" | DigitalChannel>("all");
  const [addOpen, setAddOpen] = React.useState(false);
  const blank = () => ({
    channel: "paytm" as DigitalChannel,
    date: TODAY,
    time: istNow().time,
    amount: "",
    shift: String(s.currentShift),
    caId: "",
    reference: "",
    note: "",
  });
  const [form, setForm] = React.useState(blank);

  const { from, to } = periodRange(period, anchor);
  const sum = summarizeDigital(s.digitalPayments, from, to);
  const days = sum.days.filter((d) => d.date <= TODAY);
  const entries =
    channel === "all" ? sum.payments : sum.payments.filter((p) => p.channel === channel);
  const cas = s.employees.filter((e) => e.role === "CA" && e.status !== "inactive");
  const atLatest = to >= TODAY;

  const rangeLabel =
    period === "daily"
      ? `${formatWeekday(from)}, ${formatDate(from)}`
      : `${formatDate(from)} – ${formatDate(to < TODAY ? to : TODAY)}`;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(form.amount);
    if (!(amount > 0) || !form.date) {
      toast.error("Enter the date and an amount above ₹0.");
      return;
    }
    s.addDigitalPayment({
      channel: form.channel,
      date: form.date,
      time: form.time || "00:00",
      amount,
      ...(form.shift ? { shift: Number(form.shift) as ShiftId } : {}),
      ...(form.caId ? { caId: form.caId } : {}),
      reference: form.reference.trim(),
      note: form.note.trim(),
    });
    toast.success(`${CHANNEL_LABEL[form.channel]} payment of ${formatINR(amount)} added`);
    setAddOpen(false);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Digital Payments"
        subtitle="Paytm, Xtra Power, ICICI Pinelabs and miscellaneous · daily, weekly and monthly"
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                downloadCsv(`digital-payments-${from}_to_${to}.csv`, digitalCsv(days));
                toast.success("Digital payments CSV downloaded");
              }}
            >
              <Download className="size-4" /> CSV
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setForm({ ...blank(), date: period === "daily" ? anchor : TODAY });
                setAddOpen(true);
              }}
            >
              <Plus className="size-4" /> Add Payment
            </Button>
          </div>
        }
      />

      <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
        <Segmented
          size="sm"
          value={period}
          onChange={setPeriod}
          options={[
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
            { value: "monthly", label: "Monthly" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            aria-label="Previous period"
            onClick={() => setAnchor((a) => shiftAnchor(period, a, -1))}
          >
            <ChevronLeft className="size-4" />
          </Button>
          {period === "monthly" ? (
            <input
              type="month"
              aria-label="Month"
              value={anchor.slice(0, 7)}
              max={TODAY.slice(0, 7)}
              onChange={(e) => e.target.value && setAnchor(`${e.target.value}-01`)}
              className="h-8 rounded-lg border border-input bg-card px-2 text-sm shadow-sm"
            />
          ) : (
            <input
              type="date"
              aria-label={period === "weekly" ? "Any day in the week" : "Date"}
              value={anchor}
              max={TODAY}
              onChange={(e) => e.target.value && setAnchor(e.target.value)}
              className="h-8 rounded-lg border border-input bg-card px-2 text-sm shadow-sm"
            />
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label="Next period"
            disabled={atLatest}
            onClick={() => {
              const next = shiftAnchor(period, anchor, 1);
              setAnchor(next > TODAY ? TODAY : next);
            }}
          >
            <ChevronRight className="size-4" />
          </Button>
          {!atLatest && (
            <Button variant="outline" size="sm" onClick={() => setAnchor(TODAY)}>
              Today
            </Button>
          )}
          <span className="text-sm font-medium">{rangeLabel}</span>
        </div>
      </Card>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <Stat
          label="Total Digital"
          value={formatINR(sum.totals.total)}
          sub={`${sum.payments.length} entries`}
          tone="primary"
        />
        {CHANNELS.map((c) => (
          <Stat
            key={c}
            label={CHANNEL_LABEL[c]}
            value={formatINR(sum.totals[c])}
            sub={`${pct(sum.totals[c], sum.totals.total)} of digital`}
            tone={CHANNEL_TONE[c]}
          />
        ))}
      </div>

      {/* Channel share bar */}
      {sum.totals.total > 0 && (
        <Card className="p-3">
          <div className="flex h-3 overflow-hidden rounded-full bg-muted">
            {CHANNELS.map((c) => (
              <div
                key={c}
                className={cn(
                  c === "paytm" && "bg-primary",
                  c === "xtraPower" && "bg-warning",
                  c === "pinelabs" && "bg-accent",
                  c === "misc" && "bg-success",
                )}
                style={{ width: pct(sum.totals[c], sum.totals.total) }}
                title={`${CHANNEL_LABEL[c]} ${formatINR(sum.totals[c])}`}
              />
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted-foreground">
            {CHANNELS.map((c) => (
              <span key={c} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    "size-2.5 rounded-full",
                    c === "paytm" && "bg-primary",
                    c === "xtraPower" && "bg-warning",
                    c === "pinelabs" && "bg-accent",
                    c === "misc" && "bg-success",
                  )}
                />
                {CHANNEL_LABEL[c]} {pct(sum.totals[c], sum.totals.total)}
              </span>
            ))}
          </div>
        </Card>
      )}

      {/* Breakdown table: by shift for a day, by date for a week or month */}
      <Card>
        <CardHead
          title={period === "daily" ? "Shift-wise Breakdown" : "Date-wise Breakdown"}
          subtitle={
            period === "daily"
              ? "Digital payments per shift and channel"
              : "Tap a date to open that day's payments"
          }
        />
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
                <th className="px-3 py-2 font-medium">{period === "daily" ? "Shift" : "Date"}</th>
                {CHANNELS.map((c) => (
                  <th key={c} className="px-3 py-2 text-right font-medium">
                    {CHANNEL_LABEL[c]}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {(period === "daily"
                ? sum.shifts.map((x) => ({
                    key: `S${x.shift}`,
                    label: `Shift ${x.shift}`,
                    t: x,
                    date: null,
                  }))
                : [...days].reverse().map((x) => ({
                    key: x.date,
                    label: `${formatWeekday(x.date)} ${formatDate(x.date)}`,
                    t: x,
                    date: x.date,
                  }))
              ).map((row) => (
                <tr
                  key={row.key}
                  className={cn(
                    "border-b last:border-0",
                    row.date && "cursor-pointer hover:bg-muted/40",
                  )}
                  onClick={
                    row.date
                      ? () => {
                          setPeriod("daily");
                          setAnchor(row.date!);
                        }
                      : undefined
                  }
                >
                  <td className="whitespace-nowrap px-3 py-2 font-medium">{row.label}</td>
                  {CHANNELS.map((c) => (
                    <td key={c} className="num px-3 py-2 text-right">
                      {row.t[c] ? (
                        formatINR(row.t[c])
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  ))}
                  <td className="num px-3 py-2 text-right font-bold">{formatINR(row.t.total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t bg-muted/50 font-semibold">
                <td className="px-3 py-2">Total</td>
                {CHANNELS.map((c) => (
                  <td key={c} className="num px-3 py-2 text-right">
                    {formatINR(sum.totals[c])}
                  </td>
                ))}
                <td className="num px-3 py-2 text-right text-primary">
                  {formatINR(sum.totals.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </Card>

      {/* Individual entries */}
      <Card>
        <CardHead
          title="Payment Entries"
          subtitle={`${entries.length} in this ${period === "daily" ? "day" : period === "weekly" ? "week" : "month"}`}
          action={
            <NativeSelect
              className="h-8 w-44 text-xs"
              value={channel}
              onChange={(e) => setChannel(e.target.value as "all" | DigitalChannel)}
            >
              <option value="all">All channels</option>
              {CHANNELS.map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </option>
              ))}
            </NativeSelect>
          }
        />
        <DataTable
          rows={entries.slice(0, 300)}
          rowKey={(p) => p.id}
          empty={
            <div className="p-5 text-sm text-muted-foreground">
              No digital payments in this period.
            </div>
          }
          cols={[
            {
              key: "when",
              head: "Date / Time",
              cell: (p) => (
                <span className="num whitespace-nowrap text-xs">
                  {formatDate(p.date)} · {p.time}
                </span>
              ),
            },
            {
              key: "ch",
              head: "Channel",
              cell: (p) => <Pill tone={CHANNEL_TONE[p.channel]}>{CHANNEL_LABEL[p.channel]}</Pill>,
            },
            { key: "sh", head: "Shift", cell: (p) => (p.shift ? `S${p.shift}` : "—") },
            { key: "ca", head: "CA", cell: (p) => (p.caId ? employeeName(s, p.caId) : "—") },
            {
              key: "ref",
              head: "Reference / Note",
              cell: (p) => (
                <span className="text-xs text-muted-foreground">
                  {[p.reference, p.note].filter(Boolean).join(" · ") || "—"}
                </span>
              ),
            },
            {
              key: "amt",
              head: "Amount",
              align: "right",
              cell: (p) => <b className="num">{formatINR(p.amount, { decimals: true })}</b>,
            },
            {
              key: "del",
              head: "",
              align: "right",
              cell: (p) => (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete payment"
                  onClick={() => {
                    if (
                      !window.confirm(
                        `Delete this ${CHANNEL_LABEL[p.channel]} payment of ${formatINR(p.amount)}?`,
                      )
                    )
                      return;
                    s.removeDigitalPayment(p.id);
                    toast.success("Payment deleted");
                  }}
                >
                  <Trash2 className="size-4 text-danger" />
                </Button>
              ),
            },
          ]}
          mobile={(p) => (
            <div className="flex items-center justify-between gap-3">
              <div>
                <Pill tone={CHANNEL_TONE[p.channel]}>{CHANNEL_LABEL[p.channel]}</Pill>
                <div className="mt-1 text-xs text-muted-foreground">
                  {formatDate(p.date)} · {p.time}
                  {p.shift ? ` · S${p.shift}` : ""}
                  {p.caId ? ` · ${employeeName(s, p.caId)}` : ""}
                </div>
              </div>
              <b className="num">{formatINR(p.amount)}</b>
            </div>
          )}
        />
        {entries.length > 300 && (
          <div className="border-t px-4 py-2 text-xs text-muted-foreground">
            Showing the latest 300 of {entries.length}. Download the CSV for day totals.
          </div>
        )}
      </Card>

      <FormSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Add Digital Payment"
        description="Record a payment received through Paytm, Xtra Power, ICICI Pinelabs or another digital mode."
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="digital-form" className="flex-1">
              Save
            </Button>
          </>
        }
      >
        <form id="digital-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Payment Channel" required>
            <Segmented
              size="sm"
              value={form.channel}
              onChange={(v) => setForm((f) => ({ ...f, channel: v }))}
              options={CHANNELS.map((c) => ({ value: c, label: CHANNEL_LABEL[c] }))}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)" required>
              <Input
                type="number"
                min="0"
                value={form.amount}
                onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
              />
            </Field>
            <Field label="Shift">
              <NativeSelect
                value={form.shift}
                onChange={(e) => setForm((f) => ({ ...f, shift: e.target.value }))}
              >
                <option value="">Not shift-specific</option>
                {s.shifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date" required>
              <Input
                type="date"
                max={TODAY}
                value={form.date}
                onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              />
            </Field>
            <Field label="Time">
              <Input
                type="time"
                value={form.time}
                onChange={(e) => setForm((f) => ({ ...f, time: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="CA (optional)">
            <NativeSelect
              value={form.caId}
              onChange={(e) => setForm((f) => ({ ...f, caId: e.target.value }))}
            >
              <option value="">Not linked to a CA</option>
              {cas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.empId})
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Reference / Transaction ID">
            <Input
              placeholder="e.g. UTR, settlement or batch number"
              value={form.reference}
              onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))}
            />
          </Field>
          <Field label="Note">
            <Input
              value={form.note}
              onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
            />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
