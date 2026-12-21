"use client";

import * as React from "react";
import { Plus, Shirt, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { formatDate, formatINR } from "@/lib/format";
import { shortageTotal, uniformTotals } from "@/lib/domain/shortage";
import { Card, CardHead, Pill } from "@/components/shared/kit";
import { UniformSheet } from "@/features/employees/UniformSheet";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Employee } from "@/data/types";

/** Balance shortage (date-wise, this month) and uniform records for one employee. */
export function EmployeeLedgers({
  employee,
  canManage,
}: {
  employee: Employee;
  canManage: boolean;
}) {
  const s = useApp();
  const month = TODAY.slice(0, 7);
  const [uniformOpen, setUniformOpen] = React.useState(false);

  const entries = s.shortages
    .filter((e) => e.employeeId === employee.id && e.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date));
  const monthTotal = shortageTotal(s.shortages, employee.id, month);
  const allTime = shortageTotal(s.shortages, employee.id);
  const uniforms = employee.uniforms ?? [];
  const ut = uniformTotals(uniforms);

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHead
          title="Balance Shortage"
          subtitle={`${month} · date-wise · added to salary deductions`}
          action={
            <div className="text-right">
              <div
                className={cn(
                  "num text-lg font-bold",
                  monthTotal > 0 ? "text-danger" : "text-foreground",
                )}
              >
                {formatINR(monthTotal)}
              </div>
              <div className="text-[11px] text-muted-foreground">All time {formatINR(allTime)}</div>
            </div>
          }
        />
        {entries.length ? (
          <div className="max-h-72 divide-y overflow-y-auto">
            {entries.map((e) => (
              <div
                key={e.id}
                className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
              >
                <div>
                  <div className="font-medium">{formatDate(e.date)}</div>
                  <div className="text-xs text-muted-foreground">
                    {e.source === "settlement" ? "Account closing" : "Manual"}
                    {e.note && ` · ${e.note}`}
                  </div>
                </div>
                <b className={cn("num", e.amount > 0 ? "text-danger" : "text-success")}>
                  {e.amount > 0 ? "−" : "+"}
                  {formatINR(Math.abs(e.amount))}
                </b>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-5 text-sm text-muted-foreground">No balance shortage this month.</div>
        )}
      </Card>

      <Card>
        <CardHead
          title="Uniform"
          subtitle={
            ut.count
              ? `${ut.count} issue${ut.count > 1 ? "s" : ""} · ${formatINR(ut.paid)} paid by station · ${formatINR(ut.deducted)} deducted`
              : "No uniform issued yet"
          }
          action={
            canManage && (
              <Button size="sm" variant="outline" onClick={() => setUniformOpen(true)}>
                <Plus className="size-4" /> Add
              </Button>
            )
          }
        />
        {uniforms.length ? (
          <div className="max-h-72 divide-y overflow-y-auto">
            {[...uniforms]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((x) => (
                <div
                  key={x.id}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-sm"
                >
                  <div className="flex items-center gap-2.5">
                    <Shirt className="size-4 shrink-0 text-primary" />
                    <div>
                      <div className="font-medium">
                        {x.item} × {x.qty}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {formatDate(x.date)}
                        {x.note && ` · ${x.note}`}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <b className="num">{formatINR(x.amount)}</b>
                      <div>
                        <Pill tone={x.mode === "deducted" ? "warning" : "success"}>
                          {x.mode === "deducted" ? "From salary" : "Paid by station"}
                        </Pill>
                      </div>
                    </div>
                    {canManage && (
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label={`Delete ${x.item}`}
                        onClick={() => {
                          s.removeUniform(employee.id, x.id);
                          toast.success("Uniform record deleted");
                        }}
                      >
                        <Trash2 className="size-4 text-danger" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        ) : (
          <div className="p-5 text-sm text-muted-foreground">
            Record shirts, trousers, caps and other uniform given to this employee.
          </div>
        )}
      </Card>

      <UniformSheet employee={employee} open={uniformOpen} onOpenChange={setUniformOpen} />
    </div>
  );
}
