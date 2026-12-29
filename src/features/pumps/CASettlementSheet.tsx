"use client";

import * as React from "react";
import { toast } from "sonner";
import { Camera, CheckCircle2, Lock, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/store/app-store";
import { employeeName } from "@/lib/domain/selectors";
import { denominationTotal } from "@/lib/domain/calc";
import { ACCOUNT_LABEL, TESTING_KIND_LABEL, computeSettlement } from "@/lib/domain/ca-settlement";
import { formatDate, formatINR, formatL, formatMeter, formatTime } from "@/lib/format";
import type {
  DigitalChannel,
  CAAccountType,
  CAHandover,
  CashDenominations,
  SettlementTesting,
  TestingKind,
} from "@/data/types";
import { FormSheet } from "@/components/shared/FormSheet";
import { CashDenominationInput } from "@/components/shared/CashDenominationInput";
import { Field, FuelTag, Input, NativeSelect, Pill, Segmented } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { useOnOpen } from "@/hooks/use-on-open";
import { cn } from "@/lib/utils";
import { UdharLines, type UdharDraft } from "@/features/pumps/UdharLines";
import { CHANNELS, CHANNEL_LABEL } from "@/lib/domain/digital";
import { TODAY } from "@/data/mock";

const num = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

type TestingDraft = { nozzleId: string; kind: TestingKind; qty: string };

const EXTRA_FIELDS = [
  { key: "lubricantSales", label: "Lubricant Sales (₹)", sign: "+" },
  { key: "nfrPuc", label: "NFR · PUC (₹)", sign: "+" },
  { key: "nfrStore", label: "NFR · Store (₹)", sign: "+" },
] as const;
type ExtraKey = (typeof EXTRA_FIELDS)[number]["key"];
const NO_EXTRAS: Record<ExtraKey, string> = {
  lubricantSales: "",
  nfrPuc: "",
  nfrStore: "",
};

const NO_DIGITAL: Record<DigitalChannel, string> = {
  paytm: "",
  xtraPower: "",
  pinelabs: "",
  misc: "",
};

const udharTotal = (lines: UdharDraft[]) =>
  Math.round(lines.reduce((a, l) => a + num(l.amount), 0) * 100) / 100;

/** Side panel to close the outgoing CA's account for one handover. */
export function CASettlementSheet({
  handover,
  open,
  onOpenChange,
}: {
  handover: CAHandover | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const s = useApp();
  const [accountType, setAccountType] = React.useState<CAAccountType>("BA");
  const [testing, setTesting] = React.useState<TestingDraft[]>([]);
  const [digital, setDigital] = React.useState<Record<DigitalChannel, string>>(NO_DIGITAL);
  const [denoms, setDenoms] = React.useState<CashDenominations>({});
  const [extras, setExtras] = React.useState(NO_EXTRAS);
  const [udharGiven, setUdharGiven] = React.useState<UdharDraft[]>([]);
  const [udharReceived, setUdharReceived] = React.useState<UdharDraft[]>([]);

  const h = handover;
  const ca = h ? s.employees.find((e) => e.id === h.fromCaId) : undefined;

  // Cash the CA already deposited this shift is filled in automatically.
  const cashDeposit = h
    ? s.deposits
        .filter((d) => d.caId === h.fromCaId && d.shift === h.shift)
        .reduce((a, d) => a + d.amount, 0)
    : 0;

  // Digital payments already logged today for this CA and shift, per channel.
  const recordedDigital = { paytm: 0, xtraPower: 0, pinelabs: 0, misc: 0 };
  if (h)
    for (const p of s.digitalPayments)
      if (p.caId === h.fromCaId && p.shift === h.shift && p.date === TODAY)
        recordedDigital[p.channel] =
          Math.round((recordedDigital[p.channel] + p.amount) * 100) / 100;
  const digitalTotal = Math.round(CHANNELS.reduce((a, c) => a + num(digital[c]), 0) * 100) / 100;

  const dropCount = h
    ? s.deposits.filter((d) => d.caId === h.fromCaId && d.shift === h.shift).length
    : 0;

  useOnOpen(open, () => {
    if (!h) return;
    setAccountType("BA");
    setTesting(
      h.readings
        .filter((r) => (r.testing ?? 0) > 0)
        .map((r) => ({ nozzleId: r.nozzleId, kind: "tank", qty: String(r.testing) })),
    );
    setDigital({
      paytm: recordedDigital.paytm ? String(recordedDigital.paytm) : "",
      xtraPower: recordedDigital.xtraPower ? String(recordedDigital.xtraPower) : "",
      pinelabs: recordedDigital.pinelabs ? String(recordedDigital.pinelabs) : "",
      misc: recordedDigital.misc ? String(recordedDigital.misc) : "",
    });
    setDenoms({});
    setExtras(NO_EXTRAS);
    setUdharGiven([]);
    setUdharReceived([]);
  });

  if (!h) return null;
  const closed = h.settlement;

  const testingList: SettlementTesting[] = testing.map((t) => ({
    nozzleId: t.nozzleId,
    kind: t.kind,
    qty: num(t.qty),
  }));
  const cashPayable = denominationTotal(denoms);
  const calc = closed
    ? computeSettlement(h.readings, closed)
    : computeSettlement(h.readings, {
        accountType,
        testing: testingList,
        cashDeposit,
        digital: digitalTotal,
        cashPayable,
        lubricantSales: num(extras.lubricantSales),
        creditRecovery: udharTotal(udharReceived),
        creditSales: udharTotal(udharGiven),
        nfrPuc: num(extras.nfrPuc),
        nfrStore: num(extras.nfrStore),
      });
  const type = closed?.accountType ?? accountType;

  const closeAccount = () => {
    if (calc.overTested) {
      toast.error(`${calc.overTested}: testing is more than the fuel sold on that nozzle.`);
      return;
    }
    const cashier = accountType === "CA";
    if (cashier) {
      const all = [...udharGiven, ...udharReceived];
      if (all.some((l) => !l.customerId || num(l.amount) <= 0)) {
        toast.error("Every udhar line needs a person and an amount, or remove the empty line.");
        return;
      }
    }
    const creditLines = cashier
      ? [
          ...udharGiven.map((l) => ({ kind: "sale" as const, l })),
          ...udharReceived.map((l) => ({ kind: "recovery" as const, l })),
        ].map(({ kind, l }) => ({
          customerId: l.customerId,
          kind,
          amount: num(l.amount),
          ...(l.vehicle ? { vehicle: l.vehicle } : {}),
        }))
      : [];
    const res = s.settleHandover(h.id, {
      accountType,
      creditLines,
      testing: testingList.filter((t) => t.qty > 0),
      cashDeposit,
      digital: digitalTotal,
      digitalByChannel: {
        paytm: num(digital.paytm),
        xtraPower: num(digital.xtraPower),
        pinelabs: num(digital.pinelabs),
        misc: num(digital.misc),
      },
      cashPayable,
      denominations: denoms,
      lubricantSales: cashier ? num(extras.lubricantSales) : 0,
      creditRecovery: cashier ? udharTotal(udharReceived) : 0,
      creditSales: cashier ? udharTotal(udharGiven) : 0,
      nfrPuc: cashier ? num(extras.nfrPuc) : 0,
      nfrStore: cashier ? num(extras.nfrStore) : 0,
      totalLitres: calc.totalLitres,
      salesAmount: calc.salesAmount,
      totalDue: calc.totalDue,
      shortage: calc.shortage,
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    toast.success(
      calc.shortage > 0
        ? `Account closed · ${formatINR(calc.shortage)} shortage added to ${ca?.name ?? "CA"}'s salary deductions`
        : "Account closed",
    );
    onOpenChange(false);
  };

  const shortageTone =
    calc.shortage > 0 ? "text-danger" : calc.shortage < 0 ? "text-success" : "text-foreground";

  return (
    <FormSheet
      wide
      open={open}
      onOpenChange={onOpenChange}
      title={`${ca?.name ?? employeeName(s, h.fromCaId)} · Account Closing`}
      description={`Pump ${h.pump} · ${h.side === "front" ? "Front" : "Back"} · Shift ${h.shift} · ${h.toCaId ? "handed over" : "nozzles closed"} at ${h.time}`}
      footer={
        closed ? (
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            Close
          </Button>
        ) : (
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" className="flex-1" onClick={closeAccount}>
              <Lock className="mr-1.5 size-4" /> Close Account
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        {closed ? (
          <div className="flex items-center gap-2 rounded-lg border border-success/40 bg-success-soft px-3 py-2 text-xs text-success">
            <CheckCircle2 className="size-4 shrink-0" />
            Closed as {ACCOUNT_LABEL[closed.accountType]} by {closed.closedBy} ·{" "}
            {formatDate(closed.closedAt)} {formatTime(closed.closedAt)}
          </div>
        ) : (
          <Field label="Account Type" required>
            <Segmented
              size="sm"
              value={accountType}
              onChange={setAccountType}
              options={[
                { value: "BA", label: ACCOUNT_LABEL.BA },
                { value: "CA", label: ACCOUNT_LABEL.CA },
              ]}
            />
          </Field>
        )}

        {/* Pump photo taken at handover */}
        <section className="space-y-1.5">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold">
            <Camera className="size-3.5" /> Pump Photo at Handover
          </h3>
          {h.photo ? (
            <a
              href={h.photo.url}
              download={h.photo.name || "pump-photo.jpg"}
              title="Download photo"
            >
              <img
                src={h.photo.url}
                alt={`Pump ${h.pump} at ${h.time}`}
                className="max-h-72 w-full rounded-lg border bg-black object-contain"
              />
            </a>
          ) : (
            <p className="rounded-lg border border-dashed px-3 py-2 text-xs text-muted-foreground">
              No photo was taken for this handover.
            </p>
          )}
        </section>

        {/* Meters */}
        <section className="space-y-1.5">
          <h3 className="text-xs font-semibold">Meter Readings</h3>
          <div className="divide-y rounded-lg border bg-card text-xs">
            {calc.rows.map((r) => {
              const reading = h.readings.find((x) => x.nozzleId === r.nozzleId);
              return (
                <div
                  key={r.nozzleId}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
                >
                  <div className="flex items-center gap-1.5">
                    <b>{r.nozzleId}</b>
                    {reading && <FuelTag fuel={reading.fuel} />}
                  </div>
                  <span className="num text-muted-foreground">
                    {formatMeter(r.opening)} → {formatMeter(r.closing)}
                    {r.testing > 0 && ` − ${formatL(r.testing, 2)} testing`}
                  </span>
                  <span className="num">
                    <b className={r.litres < 0 ? "text-danger" : "text-primary"}>
                      {formatL(r.litres, 2)}
                    </b>{" "}
                    × ₹{r.rate.toFixed(2)} = <b>{formatINR(r.amount, { decimals: true })}</b>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Testing */}
        <section className="space-y-1.5">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold">Testing</h3>
            <div className="flex gap-1.5">
              <Pill tone="primary">Tank {formatL(calc.tankTesting, 2)}</Pill>
              <Pill tone="accent">Customer {formatL(calc.customerTesting, 2)}</Pill>
            </div>
          </div>
          {closed ? null : (
            <>
              {testing.map((t, i) => (
                <div key={i} className="grid grid-cols-[1fr_1.3fr_1fr_auto] gap-2">
                  <NativeSelect
                    aria-label="Testing nozzle"
                    className="h-9 text-xs"
                    value={t.nozzleId}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTesting((p) => p.map((x, j) => (j === i ? { ...x, nozzleId: v } : x)));
                    }}
                  >
                    {h.readings.map((r) => (
                      <option key={r.nozzleId}>{r.nozzleId}</option>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    aria-label="Testing type"
                    className="h-9 text-xs"
                    value={t.kind}
                    onChange={(e) => {
                      const v = e.target.value as TestingKind;
                      setTesting((p) => p.map((x, j) => (j === i ? { ...x, kind: v } : x)));
                    }}
                  >
                    <option value="tank">{TESTING_KIND_LABEL.tank}</option>
                    <option value="customer">{TESTING_KIND_LABEL.customer}</option>
                  </NativeSelect>
                  <Input
                    type="number"
                    min="0"
                    placeholder="Litres"
                    aria-label="Testing litres"
                    className="h-9 text-xs"
                    value={t.qty}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTesting((p) => p.map((x, j) => (j === i ? { ...x, qty: v } : x)));
                    }}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    aria-label="Remove testing row"
                    onClick={() => setTesting((p) => p.filter((_, j) => j !== i))}
                  >
                    <Trash2 className="size-3.5 text-danger" />
                  </Button>
                </div>
              ))}
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() =>
                  setTesting((p) => [
                    ...p,
                    { nozzleId: h.readings[0]?.nozzleId ?? "", kind: "tank", qty: "" },
                  ])
                }
              >
                <Plus className="size-3.5" /> Add Testing
              </Button>
            </>
          )}
          {closed &&
            closed.testing.map((t, i) => (
              <div key={i} className="text-xs text-muted-foreground">
                {t.nozzleId} · {TESTING_KIND_LABEL[t.kind]} · {formatL(t.qty, 2)}
              </div>
            ))}
        </section>

        {/* Cashier account extras */}
        {type === "CA" && (
          <section className="space-y-1.5">
            <h3 className="text-xs font-semibold">Cashier Account Items</h3>
            <div className="grid grid-cols-2 gap-3">
              {EXTRA_FIELDS.map((f) => (
                <Field key={f.key} label={`${f.sign} ${f.label}`}>
                  {closed ? (
                    <div className="num text-sm font-semibold">{formatINR(closed[f.key])}</div>
                  ) : (
                    <Input
                      type="number"
                      min="0"
                      value={extras[f.key]}
                      onChange={(e) => {
                        const v = e.target.value;
                        setExtras((p) => ({ ...p, [f.key]: v }));
                      }}
                    />
                  )}
                </Field>
              ))}
            </div>
            <UdharLines
              kind="sale"
              drafts={udharGiven}
              onChange={setUdharGiven}
              closedLines={closed?.creditLines?.filter((l) => l.kind === "sale")}
            />
            <UdharLines
              kind="recovery"
              drafts={udharReceived}
              onChange={setUdharReceived}
              closedLines={closed?.creditLines?.filter((l) => l.kind === "recovery")}
            />
          </section>
        )}

        {/* Money received */}
        <section className="space-y-3">
          <h3 className="text-xs font-semibold">Payments</h3>
          <div className="grid grid-cols-2 gap-3">
            <Field
              label="Cash Deposited"
              hint={`${dropCount} cash drop${dropCount === 1 ? "" : "s"} this shift (auto)`}
            >
              <div className="num flex h-10 items-center rounded-lg border bg-muted px-3 text-sm font-semibold">
                {formatINR(closed?.cashDeposit ?? cashDeposit)}
              </div>
            </Field>
          </div>
          <div className="space-y-2 rounded-xl border bg-card p-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-semibold">Digital Payments</div>
                <div className="text-[11px] text-muted-foreground">
                  How much came in on each medium this shift
                </div>
              </div>
              <b className="num text-sm text-primary">
                {formatINR(closed ? closed.digital : digitalTotal)}
              </b>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {CHANNELS.map((c) => {
                const rec = recordedDigital[c];
                const entered = num(digital[c]);
                return (
                  <Field
                    key={c}
                    label={`${CHANNEL_LABEL[c]} (₹)`}
                    error={
                      !closed && entered < rec
                        ? `Less than the ${formatINR(rec)} already recorded`
                        : null
                    }
                    hint={
                      closed
                        ? undefined
                        : rec
                          ? `${formatINR(rec)} recorded so far`
                          : "Nothing recorded yet"
                    }
                  >
                    {closed ? (
                      <div className="num flex h-10 items-center text-sm font-semibold">
                        {closed.digitalByChannel ? formatINR(closed.digitalByChannel[c]) : "—"}
                      </div>
                    ) : (
                      <Input
                        type="number"
                        min="0"
                        value={digital[c]}
                        onChange={(e) => {
                          const v = e.target.value;
                          setDigital((p) => ({ ...p, [c]: v }));
                        }}
                      />
                    )}
                  </Field>
                );
              })}
            </div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between text-xs font-medium">
              <span>Balance Cash Payable</span>
              <b className="num">{formatINR(closed?.cashPayable ?? cashPayable)}</b>
            </div>
            <CashDenominationInput
              value={closed?.denominations ?? denoms}
              onChange={closed ? () => {} : setDenoms}
            />
          </div>
        </section>

        {/* Result */}
        <section className="space-y-1 rounded-xl border border-primary/30 bg-primary-soft/40 p-3 text-xs">
          <Row
            label={`Fuel sales · ${formatL(calc.totalLitres, 2)}`}
            value={formatINR(calc.salesAmount, { decimals: true })}
          />
          {type === "CA" && (
            <Row
              label="Lubes + Recovery + NFR − Credit Sales"
              value={formatINR(calc.extras, { decimals: true })}
            />
          )}
          <Row label="Total due" value={formatINR(calc.totalDue, { decimals: true })} strong />
          <Row
            label="Deposited + Digital + Balance Cash"
            value={`− ${formatINR(calc.received, { decimals: true })}`}
          />
          <div className="mt-1 flex items-center justify-between border-t border-primary/20 pt-1.5">
            <span className="font-semibold">
              {calc.shortage > 0
                ? "Balance Shortage"
                : calc.shortage < 0
                  ? "Excess Cash"
                  : "Balance"}
            </span>
            <span className={cn("num text-base font-bold", shortageTone)}>
              {formatINR(Math.abs(calc.shortage), { decimals: true })}
            </span>
          </div>
          {calc.shortage > 0 && (
            <p className="text-[11px] text-muted-foreground">
              {closed ? "Was added" : "Will be added"} to {ca?.name ?? "the CA"}&apos;s salary
              deductions for this month.
            </p>
          )}
        </section>
      </div>
    </FormSheet>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={strong ? "font-semibold" : "text-muted-foreground"}>{label}</span>
      <span className={cn("num", strong && "font-bold")}>{value}</span>
    </div>
  );
}
