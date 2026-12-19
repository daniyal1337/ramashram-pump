"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Fuel, UserCog, Wrench } from "lucide-react";
import { useApp } from "@/store/app-store";
import { pumpSaleToday, pumpState } from "@/lib/domain/selectors";
import { formatINR, formatL } from "@/lib/format";
import type { Side } from "@/data/types";
import { PageHeader, Stat } from "@/components/shared/kit";
import { ForecourtMap } from "@/features/pumps/ForecourtMap";
import { AssignSheet } from "@/features/pumps/AssignSheet";
import { ShiftSwitch } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";

export function PumpsView() {
  const s = useApp();
  const router = useRouter();
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [pick, setPick] = React.useState<{ pump: number; side: Side }>({ pump: 1, side: "front" });

  const activeCount = s.pumps.filter((p) => p.status === "active").length;
  const maintCount = s.pumps.length - activeCount;
  const assignedPairs = s.assignments.filter((a) => a.shift === s.currentShift).length;
  const todayTotals = s.pumps.reduce(
    (acc, p) => {
      const ps = pumpSaleToday(s, p.id);
      return { litres: acc.litres + ps.litres, amount: acc.amount + ps.amount };
    },
    { litres: 0, amount: 0 },
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Pump Stations — Forecourt Layout"
        subtitle="Tap a front/back nozzle pair to assign a CA, or tap any pump header to open pump & nozzle details."
        actions={
          <>
            <ShiftSwitch />
            <Button
              onClick={() => {
                setPick({ pump: 1, side: "front" });
                setAssignOpen(true);
              }}
            >
              <UserCog className="mr-1.5 size-4" /> Assign CA
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Active Dispensers"
          value={`${activeCount} / ${s.pumps.length}`}
          sub="24 total nozzles"
          icon={Fuel}
          tone="success"
        />
        <Stat
          label={`Shift ${s.currentShift} Pairs Assigned`}
          value={`${assignedPairs} / 12`}
          sub="Front & back nozzle pairs"
          icon={UserCog}
          tone="accent"
        />
        <Stat
          label="Forecourt Sales Today"
          value={formatINR(todayTotals.amount)}
          sub={formatL(todayTotals.litres)}
          tone="primary"
        />
        <Stat
          label="Under Maintenance"
          value={maintCount}
          sub={
            maintCount
              ? `Pump ${s.pumps
                  .filter((p) => p.status === "maintenance")
                  .map((p) => p.id)
                  .join(", ")}`
              : "None"
          }
          icon={Wrench}
          tone={maintCount ? "danger" : "success"}
        />
      </div>

      <ForecourtMap
        shift={s.currentShift}
        onPickPump={(pump) => router.push(`/pumps/${pump}`)}
        onPickPair={(pump, side) => {
          setPick({ pump, side });
          setAssignOpen(true);
        }}
      />

      {/* Legend / Status overview */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {s.pumps.map((p) => {
          const st = pumpState(s, p.id, s.currentShift);
          const sale = pumpSaleToday(s, p.id);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => router.push(`/pumps/${p.id}`)}
              className="flex items-center justify-between rounded-xl border bg-card p-3.5 text-left shadow-card transition-shadow hover:shadow-raised"
            >
              <div>
                <div className="text-sm font-semibold">
                  Pump {p.id} · Row {p.row}
                </div>
                <div className="text-xs text-muted-foreground">
                  {p.machineId} · {p.make}
                </div>
              </div>
              <div className="text-right">
                <div className="num text-sm font-semibold">{formatINR(sale.amount)}</div>
                <div className="text-xs text-muted-foreground">{st}</div>
              </div>
            </button>
          );
        })}
      </div>

      <AssignSheet
        open={assignOpen}
        onOpenChange={setAssignOpen}
        initialPump={pick.pump}
        initialSide={pick.side}
        initialShift={s.currentShift}
      />
    </div>
  );
}
