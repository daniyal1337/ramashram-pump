"use client";

import * as React from "react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import { assignmentFor, employeeName } from "@/lib/domain/selectors";
import type { ShiftId } from "@/data/types";
import { FormSheet } from "@/components/shared/FormSheet";
import { Field, Input, NativeSelect, Textarea } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";

/** Add Testing entry sheet */
export function TestingSheet({
  open,
  onOpenChange,
  shift,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  shift: ShiftId;
}) {
  const s = useApp();
  const [nozzleId, setNozzleId] = React.useState(s.nozzles[0]?.id ?? "P1-N1");
  const [qty, setQty] = React.useState("5");
  const [reason, setReason] = React.useState("5 L standard measure check");
  const [authorizedBy, setAuthorizedBy] = React.useState("Rajesh Malhotra");

  const nozzle = s.nozzles.find((n) => n.id === nozzleId) ?? s.nozzles[0]!;
  const asg = assignmentFor(s, nozzle.pump, nozzle.side, shift);
  const caId = asg?.caId ?? "";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = Number(qty);
    if (!Number.isFinite(q) || q <= 0) {
      toast.error("Enter a positive testing quantity.");
      return;
    }
    if (!reason.trim()) {
      toast.error("Enter a reason for testing.");
      return;
    }
    s.addTesting({
      shift,
      nozzleId,
      caId,
      qty: q,
      reason: reason.trim(),
      authorizedBy: authorizedBy.trim() || roleName(s.role),
    });
    toast.success(`${q} L testing logged on ${nozzleId}`);
    onOpenChange(false);
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add Fuel Testing Entry"
      description="Deducts testing litres from gross meter sale to compute net sale."
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="testing-form" className="flex-1">
            Save Testing
          </Button>
        </>
      }
    >
      <form id="testing-form" onSubmit={submit} className="space-y-3.5">
        <Field label="Nozzle &amp; Pump">
          <NativeSelect value={nozzleId} onChange={(e) => setNozzleId(e.target.value)}>
            {s.nozzles.map((n) => (
              <option key={n.id} value={n.id}>
                {n.id} · Pump {n.pump} ({n.side}) · {n.fuel}
              </option>
            ))}
          </NativeSelect>
        </Field>
        <div className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
          Shift {shift} · Assigned CA: <b className="text-foreground">{employeeName(s, caId)}</b> ·
          Fuel: <b className="text-foreground">{nozzle.fuel}</b>
        </div>
        <Field label="Testing Quantity (Litres)">
          <Input
            type="number"
            step="0.5"
            min="0.5"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
          />
        </Field>
        <Field label="Reason">
          <Textarea value={reason} onChange={(e) => setReason(e.target.value)} required />
        </Field>
        <Field label="Authorized By">
          <Input value={authorizedBy} onChange={(e) => setAuthorizedBy(e.target.value)} required />
        </Field>
      </form>
    </FormSheet>
  );
}

/** Authorized meter reading correction with mandatory audit reason */
export function CorrectReadingSheet({
  open,
  onOpenChange,
  nozzleId,
  shift,
  currentOpening,
  currentClosing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  nozzleId: string;
  shift: ShiftId;
  currentOpening: number;
  currentClosing: number | null;
}) {
  const s = useApp();
  const [field, setField] = React.useState<"opening" | "closing">("closing");
  const [val, setVal] = React.useState(String(currentClosing ?? currentOpening));
  const [reason, setReason] = React.useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(val);
    if (!Number.isFinite(num) || num < 0) {
      toast.error("Enter a valid non-negative meter value.");
      return;
    }
    const opening = field === "opening" ? num : currentOpening;
    const closing = field === "closing" ? num : currentClosing;
    if (closing != null && closing < opening) {
      toast.error("Closing reading cannot be less than the opening reading.");
      return;
    }
    if (!reason.trim()) {
      toast.error("An audit reason is required to correct a meter reading.");
      return;
    }
    s.correctReading(nozzleId, shift, field, num, reason.trim());
    toast.success(`${nozzleId} ${field} meter corrected with audit log`);
    onOpenChange(false);
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Correct Meter · ${nozzleId}`}
      description={`Shift ${shift} · Logged permanently in the correction audit trail.`}
      footer={
        <>
          <Button
            type="button"
            variant="outline"
            className="flex-1"
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button type="submit" form="correct-meter-form" className="flex-1">
            Save Correction
          </Button>
        </>
      }
    >
      <form id="correct-meter-form" onSubmit={submit} className="space-y-3.5">
        <Field label="Reading Field">
          <NativeSelect
            value={field}
            onChange={(e) => {
              const f = e.target.value as "opening" | "closing";
              setField(f);
              setVal(String(f === "opening" ? currentOpening : (currentClosing ?? currentOpening)));
            }}
          >
            <option value="closing">Closing Meter (currently {currentClosing ?? "empty"})</option>
            <option value="opening">Opening Meter (currently {currentOpening})</option>
          </NativeSelect>
        </Field>
        <Field label="Corrected Reading">
          <Input
            type="number"
            step="0.01"
            value={val}
            onChange={(e) => setVal(e.target.value)}
            required
          />
        </Field>
        <Field label="Reason for Correction (Required for Audit)">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Digit misread during shift handover photo check"
            required
          />
        </Field>
      </form>
    </FormSheet>
  );
}
