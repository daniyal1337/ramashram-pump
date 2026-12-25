"use client";

import * as React from "react";
import { Banknote, Receipt } from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import { employeeName } from "@/lib/domain/selectors";
import { denominationNoteCount, denominationTotal } from "@/lib/domain/calc";
import { formatINR, formatTime, istNow } from "@/lib/format";
import type { CashDenominations, ShiftId, Side } from "@/data/types";
import { CashDenominationInput } from "@/components/shared/CashDenominationInput";
import { Field, Input, Pill } from "@/components/shared/kit";
import { CashDropSlipSheet } from "@/features/pumps/CashDropSlip";

/**
 * Mid-shift cash drop: the CA on this pump hands over part of their cash before
 * the shift ends. Saved as a CA deposit, so it shows in the Cash page, the cash
 * drawer and the account closing's "Cash Deposited".
 */
export function CashDropPanel({
  formId,
  caId,
  pump,
  side,
  shift,
  onSaved,
}: {
  formId: string;
  caId: string;
  pump: number;
  side: Side;
  shift: ShiftId;
  onSaved: () => void;
}) {
  const s = useApp();
  const [denoms, setDenoms] = React.useState<CashDenominations>({});
  const [manual, setManual] = React.useState("");
  const [remarks, setRemarks] = React.useState("");
  const [slipId, setSlipId] = React.useState<string | null>(null);
  const [justSaved, setJustSaved] = React.useState(false);
  const slip = s.deposits.find((d) => d.id === slipId) ?? null;

  const counted = denominationTotal(denoms);
  const amount = denominationNoteCount(denoms) > 0 ? counted : Number(manual) || 0;
  const drops = s.deposits
    .filter((d) => d.caId === caId && d.shift === shift)
    .sort((a, b) => a.time.localeCompare(b.time));
  const dropped = drops.reduce((a, d) => a + d.amount, 0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!(amount > 0)) {
      toast.error("Count the notes or enter the amount the CA is handing over.");
      return;
    }
    const by = roleName(s.role);
    const saved = s.addCashDrop({
      caId,
      shift,
      pump,
      side,
      amount,
      time: istNow().iso,
      cashier: by,
      type: "Cash",
      remarks: [`Mid-shift cash drop · Pump ${pump} ${side}`, remarks.trim()]
        .filter(Boolean)
        .join(" · "),
      // Taken in person by owner, manager or cashier on this screen.
      status: "confirmed",
      ...(denominationNoteCount(denoms) > 0 ? { denominations: denoms } : {}),
    });
    toast.success(
      `${saved.dropNo} · ${formatINR(amount)} cash taken from ${employeeName(s, caId)}`,
    );
    setJustSaved(true);
    setSlipId(saved.id);
    setDenoms({});
    setManual("");
    setRemarks("");
    onSaved();
  };

  return (
    <form id={formId} onSubmit={submit} className="space-y-3.5">
      <div className="flex items-center justify-between gap-2 rounded-xl border bg-accent-soft/45 px-3 py-2.5 text-xs">
        <div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Taking cash from
          </div>
          <div className="font-semibold text-foreground">{employeeName(s, caId)}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Already deposited · Shift {shift}
          </div>
          <div className="num font-semibold text-primary">{formatINR(dropped)}</div>
        </div>
      </div>

      {drops.length > 0 && (
        <div className="divide-y rounded-lg border text-xs">
          {drops.map((d) => (
            <button
              type="button"
              key={d.id}
              onClick={() => {
                setJustSaved(false);
                setSlipId(d.id);
              }}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-muted/60"
            >
              <span className="min-w-0 truncate">
                {d.dropNo && (
                  <span className="mr-1.5 font-mono font-semibold text-primary">{d.dropNo}</span>
                )}
                <span className="num">{formatTime(d.time)}</span>
                <span className="text-muted-foreground"> · {d.remarks || d.type}</span>
              </span>
              <span className="flex shrink-0 items-center gap-1.5">
                {d.status === "pending" && <Pill tone="warning">pending</Pill>}
                <b className="num">{formatINR(d.amount)}</b>
                <Receipt className="size-3.5 text-muted-foreground" />
              </span>
            </button>
          ))}
        </div>
      )}

      <CashDenominationInput value={denoms} onChange={setDenoms} />

      <div className="grid grid-cols-2 gap-3">
        <Field
          label="Amount (₹)"
          hint={
            denominationNoteCount(denoms) > 0
              ? "From the note count above"
              : "Or count the notes above"
          }
        >
          {denominationNoteCount(denoms) > 0 ? (
            <div className="num flex h-10 items-center rounded-lg border bg-muted px-3 text-sm font-bold">
              {formatINR(counted)}
            </div>
          ) : (
            <Input
              type="number"
              min="0"
              value={manual}
              onChange={(e) => setManual(e.target.value)}
            />
          )}
        </Field>
        <Field label="Remarks">
          <Input
            placeholder="e.g. Too much cash in hand"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
          />
        </Field>
      </div>

      <p className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
        <Banknote className="mt-0.5 size-3.5 shrink-0" />
        Saved as a cash deposit for this CA and shift. It goes into the cash drawer and is counted
        as &quot;Cash Deposited&quot; when this CA&apos;s account is closed. A receipt with a unique
        number opens automatically after saving.
      </p>
      <CashDropSlipSheet
        deposit={slip}
        justSaved={justSaved}
        onOpenChange={(o) => {
          if (!o) setSlipId(null);
        }}
      />
    </form>
  );
}
