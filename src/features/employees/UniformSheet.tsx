"use client";

import * as React from "react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY, UNIFORM_ITEMS } from "@/data/mock";
import { formatINR } from "@/lib/format";
import { Field, Input, NativeSelect } from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import { useOnOpen } from "@/hooks/use-on-open";
import type { Employee, UniformRecord } from "@/data/types";

const EMPTY_UNIFORM = {
  date: TODAY,
  item: UNIFORM_ITEMS[0] as string,
  qty: "1",
  amount: "",
  mode: "paid" as UniformRecord["mode"],
  note: "",
};

/** Side panel to record a uniform given to one employee. */
export function UniformSheet({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee | null;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const s = useApp();
  const [u, setU] = React.useState(EMPTY_UNIFORM);
  useOnOpen(open, () => setU({ ...EMPTY_UNIFORM, date: TODAY }));
  if (!employee) return null;

  const saveUniform = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(u.amount);
    const qty = Number(u.qty);
    if (!u.item.trim() || !(qty > 0) || !(amount >= 0) || u.amount === "") {
      toast.error("Enter the item, quantity and amount.");
      return;
    }
    s.addUniform(employee.id, {
      date: u.date,
      item: u.item.trim(),
      qty,
      amount,
      mode: u.mode,
      note: u.note.trim(),
    });
    toast.success(
      u.mode === "deducted"
        ? `${formatINR(amount)} uniform added to salary deductions`
        : "Uniform recorded",
    );
    onOpenChange(false);
  };

  return (
    <FormSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Add Uniform"
      description={employee.name}
      footer={
        <>
          <Button variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" form="uniform-form" className="flex-1">
            Save
          </Button>
        </>
      }
    >
      <form id="uniform-form" onSubmit={saveUniform} className="space-y-3.5">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Item" required>
            <NativeSelect
              value={u.item}
              onChange={(e) => setU((p) => ({ ...p, item: e.target.value }))}
            >
              {UNIFORM_ITEMS.map((i) => (
                <option key={i}>{i}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Date" required>
            <Input
              type="date"
              max={TODAY}
              value={u.date}
              onChange={(e) => setU((p) => ({ ...p, date: e.target.value }))}
            />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Quantity" required>
            <Input
              type="number"
              min="1"
              value={u.qty}
              onChange={(e) => setU((p) => ({ ...p, qty: e.target.value }))}
            />
          </Field>
          <Field label="Amount (₹)" required>
            <Input
              type="number"
              min="0"
              value={u.amount}
              onChange={(e) => setU((p) => ({ ...p, amount: e.target.value }))}
            />
          </Field>
        </div>
        <Field label="Payment" required>
          <NativeSelect
            value={u.mode}
            onChange={(e) => setU((p) => ({ ...p, mode: e.target.value as UniformRecord["mode"] }))}
          >
            <option value="paid">Paid by station</option>
            <option value="deducted">Deduct from salary</option>
          </NativeSelect>
        </Field>
        <Field label="Note">
          <Input
            placeholder="e.g. Size L, winter jacket"
            value={u.note}
            onChange={(e) => setU((p) => ({ ...p, note: e.target.value }))}
          />
        </Field>
      </form>
    </FormSheet>
  );
}
