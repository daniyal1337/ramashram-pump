"use client";

import * as React from "react";
import { UserCog, Wrench, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import {
  assignmentFor,
  effectiveNozzleOpening,
  employeeName,
  nozzleRow,
  pumpFuels,
  pumpSaleToday,
  pumpState,
} from "@/lib/domain/selectors";
import { formatINR, formatL, formatMeter } from "@/lib/format";
import type { FuelType, Pump, Side, TankId } from "@/data/types";
import {
  Card,
  CardHead,
  Empty,
  FuelTag,
  NativeSelect,
  PageHeader,
  Pill,
  Stat,
} from "@/components/shared/kit";
import { AssignSheet } from "@/features/pumps/AssignSheet";
import { ShiftSwitch } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";

export function PumpDetailView({ pumpId }: { pumpId: string }) {
  const pump = useApp((s) => s.pumps.find((p) => String(p.id) === pumpId));
  if (!pump)
    return <Empty title="Pump not found" hint="Return to Pump Stations and choose a pump." />;
  return <PumpDetail pump={pump} />;
}

function PumpDetail({ pump }: { pump: Pump }) {
  const s = useApp();
  const [assignOpen, setAssignOpen] = React.useState(false);
  const [side, setSide] = React.useState<Side>("front");
  const [assignMode, setAssignMode] = React.useState<"assign" | "handover">("assign");

  const state = pumpState(s, pump.id, s.currentShift);
  const sale = pumpSaleToday(s, pump.id);
  const fuels = pumpFuels(s, pump.id);
  const nozzles = s.nozzles.filter((n) => n.pump === pump.id);

  const toggleMaint = () => {
    const next = pump.status === "active" ? "maintenance" : "active";
    s.setPumpStatus(pump.id, next);
    toast.success(`Pump ${pump.id} marked ${next}`);
  };

  const renderSide = (sd: Side) => {
    const asg = assignmentFor(s, pump.id, sd, s.currentShift);
    const list = nozzles.filter((n) => n.side === sd);
    return (
      <Card key={sd}>
        <CardHead
          title={`${sd === "front" ? "Front" : "Back"} Nozzle Pair (N${sd === "front" ? "1 & N2" : "3 & N4"})`}
          subtitle={
            asg
              ? `Assigned to ${employeeName(s, asg.caId)} (${asg.start}–${asg.end})`
              : "No CA assigned for this shift"
          }
          action={
            <Button
              size="sm"
              variant="outline"
              disabled={pump.status === "maintenance"}
              onClick={() => {
                setSide(sd);
                setAssignMode(asg ? "handover" : "assign");
                setAssignOpen(true);
              }}
            >
              <UserCog className="mr-1.5 size-3.5" /> {asg ? "Change CA / Handover" : "Assign CA"}
            </Button>
          }
        />
        <div className="divide-y">
          {list.map((n) => {
            const row = nozzleRow(s, n, s.currentShift);
            const effOpen = effectiveNozzleOpening(s, n.id, s.currentShift);
            const handedOver = effOpen !== row.opening;
            return (
              <div key={n.id} className="space-y-3 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-primary px-2 py-0.5 text-xs font-bold text-primary-foreground">
                      {n.id}
                    </span>
                    <FuelTag fuel={n.fuel} long />
                    {row.confirmed ? (
                      <Pill tone="success">Confirmed</Pill>
                    ) : (
                      <Pill tone="warning">Open</Pill>
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground">Connected Tank:</span>
                    <NativeSelect
                      value={n.tankId}
                      onChange={(e) => {
                        const tankId = e.target.value as TankId;
                        const tk = s.tanks.find((t) => t.id === tankId);
                        s.updateNozzle(n.id, { tankId, fuel: (tk?.fuel ?? n.fuel) as FuelType });
                        toast.success(`${n.id} connected to ${tk?.name ?? tankId}`);
                      }}
                      className="h-8 w-44 text-xs"
                    >
                      {s.tanks.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.fuel})
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-3 text-xs sm:grid-cols-4">
                  <div>
                    <div className="text-muted-foreground">
                      {handedOver ? "Active CA Opening" : "Opening Meter"}
                    </div>
                    <div className="num font-semibold">{formatMeter(effOpen)}</div>
                    {handedOver && (
                      <div className="text-[10px] text-primary">
                        Shift open: {formatMeter(row.opening)}
                      </div>
                    )}
                  </div>
                  <div>
                    <div className="text-muted-foreground">Closing Meter</div>
                    <div className="num font-semibold">
                      {row.closing == null ? "Running" : formatMeter(row.closing)}
                    </div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Net Sale</div>
                    <div className="num font-semibold text-primary">{formatL(row.net, 2)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Sale Value</div>
                    <div className="num font-semibold text-success">{formatINR(row.amount)}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>
    );
  };

  const frontAsg = assignmentFor(s, pump.id, "front", s.currentShift);
  const backAsg = assignmentFor(s, pump.id, "back", s.currentShift);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Pump ${pump.id} · Row ${pump.row}`}
        subtitle={`${pump.machineId} · ${pump.make} · Fuels: ${fuels.join(", ")}`}
        back="/pumps"
        actions={
          <>
            <ShiftSwitch />
            <Button
              variant={pump.status === "maintenance" ? "default" : "outline"}
              onClick={toggleMaint}
            >
              {pump.status === "maintenance" ? (
                <>
                  <CheckCircle2 className="mr-1.5 size-4" /> Mark Active
                </>
              ) : (
                <>
                  <Wrench className="mr-1.5 size-4" /> Maintenance
                </>
              )}
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Status"
          value={state}
          tone={pump.status === "maintenance" ? "danger" : "success"}
        />
        <Stat
          label="Today's Pump Sale"
          value={formatINR(sale.amount)}
          sub={formatL(sale.litres, 1)}
          tone="primary"
        />
        <Stat
          label="Front CA"
          value={frontAsg ? employeeName(s, frontAsg.caId) : "Unassigned"}
          sub={frontAsg ? `${frontAsg.start}–${frontAsg.end}` : `Shift ${s.currentShift}`}
        />
        <Stat
          label="Back CA"
          value={backAsg ? employeeName(s, backAsg.caId) : "Unassigned"}
          sub={backAsg ? `${backAsg.start}–${backAsg.end}` : `Shift ${s.currentShift}`}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {renderSide("front")}
        {renderSide("back")}
      </div>

      <AssignSheet
        open={assignOpen}
        onOpenChange={setAssignOpen}
        initialPump={pump.id}
        initialSide={side}
        initialShift={s.currentShift}
        initialMode={assignMode}
      />
    </div>
  );
}
