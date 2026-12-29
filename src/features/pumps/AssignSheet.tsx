"use client";

import * as React from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  ArrowRightLeft,
  Fuel,
  Lock,
  Trash2,
  Banknote,
} from "lucide-react";
import { useApp } from "@/store/app-store";
import { remainingTesting } from "@/lib/domain/station-rules";
import { assignmentFor, effectiveNozzleOpening, employeeName } from "@/lib/domain/selectors";
import { handoverNozzleCalc } from "@/lib/domain/calc";
import { formatINR, formatL, formatMeter, istNow } from "@/lib/format";
import type { Attachment, ShiftId, Side } from "@/data/types";
import { FormSheet } from "@/components/shared/FormSheet";
import { CameraCapture } from "@/components/shared/CameraCapture";
import { CashDropPanel } from "@/features/pumps/CashDropPanel";
import {
  Field,
  FuelTag,
  Input,
  NativeSelect,
  Pill,
  Segmented,
  Textarea,
} from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import { useOnOpen } from "@/hooks/use-on-open";

/** "New CA" value that closes the nozzle pair instead of handing it over. */
const NO_CA = "";

export function AssignSheet({
  open,
  onOpenChange,
  initialPump = 1,
  initialSide = "front",
  initialShift,
  initialMode = "assign",
  onClosed,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initialPump?: number;
  initialSide?: Side;
  initialShift?: ShiftId;
  initialMode?: "assign" | "handover" | "cash";
  /** Called with the handover id after a pair is closed with no CA, to settle the account. */
  onClosed?: (handoverId: string) => void;
}) {
  const s = useApp();
  const cas = s.employees.filter((e) => e.role === "CA" && e.status === "active");
  const [pump, setPump] = React.useState(initialPump);
  const [side, setSide] = React.useState<Side>(initialSide);
  const [shift, setShift] = React.useState<ShiftId>(initialShift ?? s.currentShift);
  const [mode, setMode] = React.useState<"assign" | "handover" | "cash">(initialMode);
  const [caId, setCaId] = React.useState(cas[0]?.id ?? "ca1");
  const [start, setStart] = React.useState("06:00");
  const [end, setEnd] = React.useState("14:00");
  const [conflictMsg, setConflictMsg] = React.useState<string | null>(null);
  const [handoverTime, setHandoverTime] = React.useState(istNow().time);
  const [handoverNote, setHandoverNote] = React.useState("");
  const [pumpPhoto, setPumpPhoto] = React.useState<Attachment | null>(null);
  const [meterInputs, setMeterInputs] = React.useState<
    Record<string, { opening: string; closing: string }>
  >({});

  const initMeters = (p: number, sd: Side, sh: ShiftId) => {
    const pair = s.nozzles.filter((n) => n.pump === p && n.side === sd);
    const next: Record<string, { opening: string; closing: string }> = {};
    for (const n of pair) {
      const openVal = effectiveNozzleOpening(s, n.id, sh);
      const rd = s.readings.find((r) => r.nozzleId === n.id && r.shift === sh);
      const suggestedClose = rd?.closing != null && rd.closing >= openVal ? String(rd.closing) : "";
      next[n.id] = { opening: String(openVal), closing: suggestedClose };
    }
    setMeterInputs(next);
  };

  useOnOpen(open, () => {
    const sh = initialShift ?? s.currentShift;
    setPump(initialPump);
    setSide(initialSide);
    setShift(sh);
    const existing = assignmentFor(s, initialPump, initialSide, sh);
    const nextMode: "assign" | "handover" | "cash" =
      existing && initialMode !== "assign" ? initialMode : "assign";
    setMode(nextMode);
    setHandoverTime(istNow().time);
    setHandoverNote("");
    setPumpPhoto(null);
    initMeters(initialPump, initialSide, sh);
    if (existing) {
      const other = cas.find((c) => c.id !== existing.caId);
      setCaId(nextMode === "handover" && other ? other.id : existing.caId);
      setStart(existing.start);
      setEnd(existing.end);
    } else {
      setCaId(cas[0]?.id ?? "ca1");
      const shInfo = s.shifts.find((x) => x.id === sh);
      setStart(shInfo?.start ?? "06:00");
      setEnd(shInfo?.end ?? "14:00");
    }
    setConflictMsg(null);
  });

  const existing = assignmentFor(s, pump, side, shift);
  const pairNozzles = s.nozzles.filter((n) => n.pump === pump && n.side === side);
  const caOtherCount = s.assignments.filter(
    (a) => a.caId === caId && a.shift === shift && !(a.pump === pump && a.side === side),
  ).length;
  const closing = mode === "handover" && caId === NO_CA;
  const incomingName = closing ? "No CA" : employeeName(s, caId);
  const handoverCandidates = existing ? cas.filter((c) => c.id !== existing.caId) : cas;

  const syncPair = (nextPump: number, nextSide: Side, nextShift: ShiftId) => {
    setPump(nextPump);
    setSide(nextSide);
    setShift(nextShift);
    const ex = assignmentFor(s, nextPump, nextSide, nextShift);
    if (!ex && mode !== "assign") setMode("assign");
    if (ex && mode === "handover" && caId === ex.caId) {
      const other = cas.find((c) => c.id !== ex.caId);
      if (other) setCaId(other.id);
    }
    initMeters(nextPump, nextSide, nextShift);
    setConflictMsg(null);
  };

  // Live handover fuel calculation per nozzle
  const handoverPreview = pairNozzles.map((n) => {
    const entry = meterInputs[n.id] ?? {
      opening: String(effectiveNozzleOpening(s, n.id, shift)),
      closing: "",
    };
    const opening = Number(entry.opening);
    const closing = entry.closing.trim() === "" ? null : Number(entry.closing);
    const valid =
      Number.isFinite(opening) &&
      opening >= 0 &&
      closing != null &&
      Number.isFinite(closing) &&
      closing >= opening;
    const rate = s.prices[n.fuel];
    const testing = existing ? remainingTesting(s, existing.caId, n.id, shift) : 0;
    const calc = valid
      ? handoverNozzleCalc(opening, closing, rate, testing)
      : { litres: 0, amount: 0 };
    return { nozzle: n, entry, opening, closing, valid, rate, ...calc };
  });
  const previewLitres = Math.round(handoverPreview.reduce((a, r) => a + r.litres, 0) * 100) / 100;
  const previewAmount = Math.round(handoverPreview.reduce((a, r) => a + r.amount, 0) * 100) / 100;

  const save = () => {
    const res = s.assign({ caId, pump, side, shift, start, end });
    if (!res.ok) {
      setConflictMsg(res.error);
      return;
    }
    toast.success(`${employeeName(s, caId)} assigned to Pump ${pump} (${side}) · Shift ${shift}`);
    onOpenChange(false);
  };

  const saveHandover = () => {
    if (!existing) return;
    const readings: Array<{ nozzleId: string; opening: number; closing: number }> = [];
    for (const item of handoverPreview) {
      if (item.closing == null || !Number.isFinite(item.closing)) {
        toast.error(`Enter closing meter reading for ${item.nozzle.id}.`);
        return;
      }
      if (!Number.isFinite(item.opening) || item.opening < 0) {
        toast.error(`Enter a valid opening reading for ${item.nozzle.id}.`);
        return;
      }
      if (item.closing < item.opening) {
        toast.error(`${item.nozzle.id} closing reading cannot be below opening (${item.opening}).`);
        return;
      }
      readings.push({ nozzleId: item.nozzle.id, opening: item.opening, closing: item.closing });
    }
    const res = s.handoverCA({
      pump,
      side,
      shift,
      toCaId: closing ? null : caId,
      time: handoverTime,
      end,
      readings,
      note: handoverNote,
      ...(pumpPhoto ? { photo: pumpPhoto } : {}),
    });
    if (!res.ok) {
      toast.error(res.error);
      return;
    }
    if (closing) {
      toast.success(
        `Pump ${pump} (${side}) closed · now take cash from ${employeeName(s, existing.caId)}`,
      );
      onOpenChange(false);
      const saved = useApp.getState().handovers[0];
      if (saved) onClosed?.(saved.id);
      return;
    }
    toast.success(
      `CA changed: ${employeeName(s, existing.caId)} → ${employeeName(s, caId)} · ${formatL(previewLitres, 2)} (${formatINR(previewAmount)}) calculated`,
    );
    onOpenChange(false);
  };

  const remove = () => {
    if (!existing) return;
    s.unassign(existing.id);
    toast.success(`Removed assignment from Pump ${pump} (${side})`);
    onOpenChange(false);
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={
        mode === "handover" && existing
          ? "Change CA & Meter Handover"
          : mode === "cash" && existing
            ? "Mid-shift Cash Drop"
            : "Assign Customer Attendant (CA)"
      }
      description={
        mode !== "assign" && existing
          ? undefined
          : "Assign a CA to a front or back nozzle pair for the selected shift."
      }
      footer={
        mode === "cash" && existing ? (
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button type="submit" form="cash-drop-form" className="flex-1">
              <Banknote className="mr-1.5 size-4" /> Take Cash
            </Button>
          </>
        ) : mode === "handover" && existing ? (
          <>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="button" className="flex-1" onClick={saveHandover}>
              {closing ? (
                <>
                  <Lock className="mr-1.5 size-4" /> Close Nozzles &amp; Take Cash
                </>
              ) : (
                <>
                  <ArrowRightLeft className="mr-1.5 size-4" /> Confirm Handover
                  <span className="hidden sm:inline">&amp; Change CA</span>
                </>
              )}
            </Button>
          </>
        ) : (
          <>
            {existing && (
              <Button type="button" variant="outline" className="text-danger" onClick={remove}>
                <Trash2 className="mr-1 size-4" /> Remove
              </Button>
            )}
            <Button type="button" className="flex-1" onClick={save}>
              {existing ? "Update Assignment" : "Assign CA"}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-3.5">
        {existing && mode !== "assign" && (
          <Segmented
            size="sm"
            value={mode}
            onChange={(next) => {
              setMode(next);
              if (next === "handover" && caId === existing.caId) {
                const other = cas.find((c) => c.id !== existing.caId);
                if (other) setCaId(other.id);
              }
              initMeters(pump, side, shift);
              setConflictMsg(null);
            }}
            options={[
              { value: "handover", label: "Change CA (Meter Handover)" },
              { value: "cash", label: "Cash Drop" },
            ]}
          />
        )}

        {mode !== "assign" && existing ? (
          <div className="space-y-1 rounded-lg bg-muted/50 px-3 py-2 text-xs">
            <div className="text-muted-foreground">
              Pump {pump} · {side === "front" ? "Front" : "Back"} (
              {pairNozzles.map((n) => `${n.id} ${n.fuel}`).join(", ")}) ·{" "}
              {s.shifts.find((x) => x.id === shift)?.name}
            </div>
            {mode === "handover" && (
              <div className="flex flex-wrap items-center gap-1.5 font-semibold">
                <span>{employeeName(s, existing.caId)}</span>
                <ArrowRight className="size-3.5 shrink-0 text-primary" aria-label="to" />
                <span className="text-primary">{incomingName}</span>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Pump Station">
                <NativeSelect
                  value={pump}
                  onChange={(e) => syncPair(Number(e.target.value), side, shift)}
                >
                  {s.pumps.map((p) => (
                    <option key={p.id} value={p.id} disabled={p.status === "maintenance"}>
                      Pump {p.id} {p.status === "maintenance" ? "(Maintenance)" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Nozzle Pair">
                <NativeSelect
                  value={side}
                  onChange={(e) => syncPair(pump, e.target.value as Side, shift)}
                >
                  <option value="front">Front (Nozzles 1 &amp; 2)</option>
                  <option value="back">Back (Nozzles 3 &amp; 4)</option>
                </NativeSelect>
              </Field>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-xs">
              <span className="text-muted-foreground">Nozzles:</span>
              {pairNozzles.map((n) => (
                <Pill key={n.id} tone="primary">
                  {n.id} · {n.fuel}
                </Pill>
              ))}
            </div>

            <Field label="Shift">
              <NativeSelect
                value={shift}
                onChange={(e) => {
                  const sh = Number(e.target.value) as ShiftId;
                  const info = s.shifts.find((x) => x.id === sh);
                  if (info) {
                    setStart(info.start);
                    setEnd(info.end);
                  }
                  syncPair(pump, side, sh);
                }}
              >
                {s.shifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    {sh.name} ({sh.start}–{sh.end})
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </>
        )}

        {mode === "cash" && existing ? (
          <CashDropPanel
            key={`${existing.caId}-${shift}`}
            formId="cash-drop-form"
            caId={existing.caId}
            pump={pump}
            side={side}
            shift={shift}
            onSaved={() => {}}
          />
        ) : mode === "handover" && existing ? (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="New (Incoming) CA">
                <NativeSelect value={caId} onChange={(e) => setCaId(e.target.value)}>
                  <option value={NO_CA}>No CA (close nozzles)</option>
                  {handoverCandidates.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.empId})
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={closing ? "Closing Time" : "Handover Time"}>
                <Input
                  type="time"
                  value={handoverTime}
                  onChange={(e) => setHandoverTime(e.target.value)}
                />
              </Field>
            </div>

            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Fuel className="size-3.5 text-primary" />
                {employeeName(s, existing.caId)} Reading
              </div>
              {handoverPreview.map(
                ({ nozzle, entry, opening, closing, valid, rate, litres, amount }) => (
                  <div key={nozzle.id} className="rounded-xl border bg-card p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-primary px-1.5 py-0.5 text-[11px] font-bold text-primary-foreground">
                          {nozzle.id}
                        </span>
                        <FuelTag fuel={nozzle.fuel} />
                      </div>
                      <span className="num text-[11px] text-muted-foreground">
                        Rate ₹{rate.toFixed(2)}/L
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Field label="Opening Reading">
                        <Input
                          type="number"
                          step="0.01"
                          aria-label={`${nozzle.id} opening reading`}
                          value={entry.opening}
                          onChange={(e) =>
                            setMeterInputs((prev) => ({
                              ...prev,
                              [nozzle.id]: {
                                opening: e.target.value,
                                closing: prev[nozzle.id]?.closing ?? "",
                              },
                            }))
                          }
                        />
                      </Field>
                      <Field label="Closing Reading">
                        <Input
                          type="number"
                          step="0.01"
                          aria-label={`${nozzle.id} closing reading`}
                          placeholder={
                            Number.isFinite(opening) ? `>= ${opening.toFixed(2)}` : "Enter closing"
                          }
                          value={entry.closing}
                          onChange={(e) =>
                            setMeterInputs((prev) => ({
                              ...prev,
                              [nozzle.id]: {
                                opening: prev[nozzle.id]?.opening ?? String(opening),
                                closing: e.target.value,
                              },
                            }))
                          }
                        />
                      </Field>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/45 px-2.5 py-1.5 text-[11px]">
                      {closing != null && closing < opening ? (
                        <span className="font-medium text-danger">
                          Closing must be ≥ opening ({formatMeter(opening)})
                        </span>
                      ) : valid ? (
                        <>
                          <span className="num text-foreground">
                            Sold: <b className="text-primary">{formatL(litres, 2)}</b> ·{" "}
                            <b className="text-success">{formatINR(amount)}</b>
                          </span>
                          <span className="num text-muted-foreground">
                            {closing ? "Next Opening" : "New CA Opening"}:{" "}
                            <b className="text-foreground">{formatMeter(closing!)}</b>
                          </span>
                        </>
                      ) : (
                        <span className="text-muted-foreground">
                          Enter closing meter to calculate fuel sold
                        </span>
                      )}
                    </div>
                  </div>
                ),
              )}
            </div>

            <div className="rounded-xl border border-primary/30 bg-primary-soft/45 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-medium text-muted-foreground">
                  {employeeName(s, existing.caId)} Fuel Calculated
                </span>
                <span className="num text-sm font-bold text-primary">
                  {formatL(previewLitres, 2)}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between">
                <span className="font-medium text-muted-foreground">Calculated Sale Value</span>
                <span className="num text-sm font-bold text-success">
                  {formatINR(previewAmount)}
                </span>
              </div>
            </div>

            <CameraCapture
              label="Pump Photo (Optional)"
              photo={pumpPhoto}
              onChange={setPumpPhoto}
            />

            <Field label="Handover Note (Optional)">
              <Textarea
                value={handoverNote}
                onChange={(e) => setHandoverNote(e.target.value)}
                placeholder="e.g. Mid-shift break / relief handover"
              />
            </Field>
          </>
        ) : (
          <>
            <Field
              label="Select Customer Attendant (CA)"
              hint={
                caOtherCount > 0
                  ? `Note: Already handling ${caOtherCount} other nozzle pair(s) in Shift ${shift}.`
                  : undefined
              }
            >
              <NativeSelect
                value={caId}
                onChange={(e) => {
                  setCaId(e.target.value);
                  setConflictMsg(null);
                }}
              >
                {cas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.empId})
                  </option>
                ))}
              </NativeSelect>
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field label="Start Time">
                <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
              </Field>
              <Field label="End Time">
                <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
              </Field>
            </div>

            {existing && (
              <div className="rounded-lg border bg-accent-soft/50 px-3 py-2 text-xs text-foreground">
                Currently assigned: <b>{employeeName(s, existing.caId)}</b> ({existing.start}–
                {existing.end})
              </div>
            )}

            {conflictMsg && (
              <div className="rounded-lg border border-warning bg-warning-soft p-3 text-xs text-warning-foreground">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="size-4 shrink-0" /> Assignment conflict
                </div>
                <p className="mt-1">{conflictMsg}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      setMode("handover");
                      initMeters(pump, side, shift);
                      setConflictMsg(null);
                    }}
                  >
                    <ArrowRightLeft className="mr-1 size-3.5" /> Handover with Meter Readings
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </FormSheet>
  );
}
