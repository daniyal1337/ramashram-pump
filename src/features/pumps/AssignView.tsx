"use client";

import * as React from "react";
import { ArrowRightLeft, Banknote, Trash2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { assignmentFor, employeeName } from "@/lib/domain/selectors";
import { formatINR, formatL, formatMeter } from "@/lib/format";
import type { FuelType, ShiftId, Side } from "@/data/types";
import {
  Avatar,
  Card,
  CardHead,
  DataTable,
  FuelTag,
  NativeSelect,
  PageHeader,
  Pill,
  Segmented,
} from "@/components/shared/kit";
import { ForecourtMap } from "@/features/pumps/ForecourtMap";
import { AssignSheet } from "@/features/pumps/AssignSheet";
import { CASettlementSheet } from "@/features/pumps/CASettlementSheet";
import { Button } from "@/components/ui/button";

export function AssignView() {
  const s = useApp();
  const [view, setView] = React.useState<"layout" | "table">("layout");
  const [shift, setShift] = React.useState<ShiftId>(s.currentShift);
  const [pumpFilter, setPumpFilter] = React.useState("all");
  const [caFilter, setCaFilter] = React.useState("all");
  const [fuelFilter, setFuelFilter] = React.useState<"all" | FuelType>("all");
  const [statusFilter, setStatusFilter] = React.useState<"all" | "assigned" | "unassigned">("all");
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const [pick, setPick] = React.useState<{
    pump: number;
    side: Side;
    mode: "assign" | "handover" | "cash";
  }>({
    pump: 1,
    side: "front",
    mode: "assign",
  });

  const [settleId, setSettleId] = React.useState<string | null>(null);
  const settling = s.handovers.find((h) => h.id === settleId) ?? null;
  const openCount = s.handovers.filter((h) => !h.settlement).length;

  const cas = s.employees.filter((e) => e.role === "CA");

  const nozzleRows = s.nozzles
    .map((n) => {
      const asg = assignmentFor(s, n.pump, n.side, shift);
      return { nozzle: n, asg, pump: s.pumps.find((p) => p.id === n.pump)! };
    })
    .filter((r) => {
      if (pumpFilter !== "all" && String(r.nozzle.pump) !== pumpFilter) return false;
      if (caFilter !== "all" && r.asg?.caId !== caFilter) return false;
      if (fuelFilter !== "all" && r.nozzle.fuel !== fuelFilter) return false;
      if (statusFilter === "assigned" && !r.asg) return false;
      if (statusFilter === "unassigned" && r.asg) return false;
      return true;
    });

  const openAssign = (
    pump: number,
    side: Side,
    mode: "assign" | "handover" | "cash" = "assign",
  ) => {
    setPick({ pump, side, mode });
    setSheetOpen(true);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Assign CA"
        subtitle="6 pumps · 24 nozzles · 12 nozzle pairs per shift"
        actions={
          <>
            <Segmented
              size="sm"
              value={view}
              onChange={setView}
              options={[
                { value: "layout", label: "Visual Layout" },
                { value: "table", label: "Assignment List" },
              ]}
            />
            <Button
              variant="outline"
              onClick={() => {
                const first = s.assignments.find((a) => a.shift === shift);
                if (!first) {
                  toast.error(`No CA is assigned in Shift ${shift} yet.`);
                  return;
                }
                openAssign(first.pump, first.side, "cash");
              }}
            >
              <Banknote className="mr-1.5 size-4" /> Cash Drop
            </Button>
            <Button variant="outline" onClick={() => openAssign(1, "front", "handover")}>
              <ArrowRightLeft className="mr-1.5 size-4" /> Change CA (Handover)
            </Button>
            <Button onClick={() => openAssign(1, "front", "assign")}>
              <UserPlus className="mr-1.5 size-4" /> Assign CA
            </Button>
          </>
        }
      />

      {/* Filters */}
      <Card className="p-3">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <NativeSelect value={shift} onChange={(e) => setShift(Number(e.target.value) as ShiftId)}>
            {s.shifts.map((sh) => (
              <option key={sh.id} value={sh.id}>
                {sh.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={pumpFilter} onChange={(e) => setPumpFilter(e.target.value)}>
            <option value="all">All Pumps</option>
            {s.pumps.map((p) => (
              <option key={p.id} value={String(p.id)}>
                Pump {p.id}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect value={caFilter} onChange={(e) => setCaFilter(e.target.value)}>
            <option value="all">All CAs</option>
            {cas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
          <NativeSelect
            value={fuelFilter}
            onChange={(e) => setFuelFilter(e.target.value as "all" | FuelType)}
          >
            <option value="all">All Fuels</option>
            <option value="MS">MS Petrol</option>
            <option value="XP95">XP95</option>
            <option value="HSD">HSD Diesel</option>
          </NativeSelect>
          <NativeSelect
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | "assigned" | "unassigned")}
          >
            <option value="all">All Status</option>
            <option value="assigned">Assigned</option>
            <option value="unassigned">Unassigned</option>
          </NativeSelect>
        </div>
      </Card>

      {view === "layout" ? (
        <ForecourtMap
          shift={shift}
          onPickPair={(pump, side) => {
            const hasCa = Boolean(assignmentFor(s, pump, side, shift));
            openAssign(pump, side, hasCa ? "handover" : "assign");
          }}
          onPickPump={(pump) => openAssign(pump, "front")}
        />
      ) : (
        <Card>
          <CardHead
            title={`Nozzle Assignments · Shift ${shift}`}
            subtitle={`${nozzleRows.length} nozzles matching filters`}
          />
          <DataTable
            rows={nozzleRows}
            rowKey={(r) => r.nozzle.id}
            mobile={(r) => (
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-1.5 text-sm font-semibold">
                    {r.nozzle.id} <FuelTag fuel={r.nozzle.fuel} />
                  </div>
                  <div className="mt-0.5 text-xs text-muted-foreground">
                    Pump {r.nozzle.pump} · {r.nozzle.side} ·{" "}
                    {r.asg ? employeeName(s, r.asg.caId) : "Unassigned"}
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    openAssign(r.nozzle.pump, r.nozzle.side, r.asg ? "handover" : "assign")
                  }
                >
                  {r.asg ? "Change CA" : "Assign"}
                </Button>
              </div>
            )}
            cols={[
              {
                key: "n",
                head: "Nozzle",
                cell: (r) => <span className="font-semibold">{r.nozzle.id}</span>,
              },
              {
                key: "p",
                head: "Pump / Side",
                cell: (r) => `Pump ${r.nozzle.pump} · ${r.nozzle.side}`,
              },
              { key: "f", head: "Fuel", cell: (r) => <FuelTag fuel={r.nozzle.fuel} /> },
              {
                key: "ca",
                head: "Assigned CA",
                cell: (r) =>
                  r.asg ? (
                    <span className="inline-flex items-center gap-2">
                      <Avatar name={employeeName(s, r.asg.caId)} size="xs" />
                      <span className="font-medium">{employeeName(s, r.asg.caId)}</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Unassigned</span>
                  ),
              },
              {
                key: "time",
                head: "Timing",
                cell: (r) => (r.asg ? `${r.asg.start}–${r.asg.end}` : "—"),
              },
              {
                key: "st",
                head: "Status",
                cell: (r) =>
                  r.pump.status === "maintenance" ? (
                    <Pill tone="danger">Maintenance</Pill>
                  ) : r.asg ? (
                    <Pill tone="success">Assigned</Pill>
                  ) : (
                    <Pill tone="warning">Unassigned</Pill>
                  ),
              },
              {
                key: "act",
                head: "",
                align: "right",
                cell: (r) => (
                  <div className="inline-flex items-center gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={r.pump.status === "maintenance"}
                      onClick={() =>
                        openAssign(r.nozzle.pump, r.nozzle.side, r.asg ? "handover" : "assign")
                      }
                    >
                      {r.asg ? "Change CA" : "Assign"}
                    </Button>
                    {r.asg && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => openAssign(r.nozzle.pump, r.nozzle.side, "cash")}
                      >
                        <Banknote className="size-3.5" /> Cash
                      </Button>
                    )}
                    {r.asg && (
                      <Button
                        size="icon"
                        variant="ghost"
                        aria-label="Remove assignment"
                        onClick={() => {
                          s.unassign(r.asg!.id);
                          toast.success("Assignment removed");
                        }}
                      >
                        <Trash2 className="size-3.5 text-danger" />
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </Card>
      )}

      {/* CA Handover Log with Opening/Closing Readings & Calculated Fuel */}
      <Card>
        <CardHead
          title="CA Handovers & Meter Readings Today"
          subtitle={
            s.handovers.length
              ? `${s.handovers.length} CA change${s.handovers.length > 1 ? "s" : ""} · ${openCount} open · tap a row to close the outgoing CA's account`
              : "Tap Change CA on any assigned nozzle pair to note closing/opening meters and auto-calculate fuel"
          }
        />
        {s.handovers.length > 0 ? (
          <DataTable
            rows={s.handovers}
            rowKey={(h) => h.id}
            onRow={(h) => setSettleId(h.id)}
            cols={[
              {
                key: "st",
                head: "Status",
                cell: (h) =>
                  h.settlement ? (
                    <Pill tone="success" dot>
                      Closed · {h.settlement.accountType}
                    </Pill>
                  ) : (
                    <Pill tone="warning" dot>
                      Open
                    </Pill>
                  ),
              },
              {
                key: "sh",
                head: "Shift / Time",
                cell: (h) => (
                  <>
                    <Pill tone="primary">S{h.shift}</Pill>{" "}
                    <span className="num ml-1 text-xs text-muted-foreground">{h.time}</span>
                  </>
                ),
              },
              {
                key: "p",
                head: "Pump & Pair",
                cell: (h) => `Pump ${h.pump} · ${h.side === "front" ? "Front" : "Back"}`,
              },
              {
                key: "ca",
                head: "CA Handover",
                cell: (h) => (
                  <span className="font-medium">
                    {employeeName(s, h.fromCaId)} <span className="text-muted-foreground">→</span>{" "}
                    <b className="text-primary">{employeeName(s, h.toCaId)}</b>
                  </span>
                ),
              },
              {
                key: "rd",
                head: "Opening → Closing Meters",
                cell: (h) => (
                  <div className="space-y-0.5 text-xs">
                    {h.readings.map((r) => (
                      <div key={r.nozzleId} className="num">
                        <b>{r.nozzleId}</b>: {formatMeter(r.opening)} → {formatMeter(r.closing)}{" "}
                        <span className="text-muted-foreground">({formatL(r.litres, 2)})</span>
                      </div>
                    ))}
                  </div>
                ),
              },
              {
                key: "l",
                head: "Fuel Sold",
                align: "right",
                cell: (h) => <b className="text-primary">{formatL(h.totalLitres, 2)}</b>,
              },
              {
                key: "a",
                head: "Calculated ₹",
                align: "right",
                cell: (h) => <b className="text-success">{formatINR(h.totalAmount)}</b>,
              },
              {
                key: "sh2",
                head: "Shortage",
                align: "right",
                cell: (h) =>
                  h.settlement ? (
                    <b
                      className={
                        h.settlement.shortage > 0 ? "text-danger" : "text-muted-foreground"
                      }
                    >
                      {h.settlement.shortage > 0 ? formatINR(h.settlement.shortage) : "—"}
                    </b>
                  ) : (
                    <span className="text-xs text-primary underline">Close account</span>
                  ),
              },
            ]}
          />
        ) : (
          <div className="px-4 py-5 text-xs text-muted-foreground">
            No mid-shift CA handovers recorded yet today. Click <b>Change CA (Handover)</b> above or
            click any assigned nozzle pair on the map.
          </div>
        )}
      </Card>

      {/* Daily assignment history across all 3 shifts */}
      <Card>
        <CardHead
          title="Today's Assignment History"
          subtitle={`${s.assignments.length} shift-pair assignments active today`}
        />
        <DataTable
          rows={s.assignments}
          rowKey={(a) => a.id}
          cols={[
            { key: "sh", head: "Shift", cell: (a) => <Pill tone="primary">Shift {a.shift}</Pill> },
            {
              key: "ca",
              head: "CA",
              cell: (a) => <span className="font-medium">{employeeName(s, a.caId)}</span>,
            },
            {
              key: "p",
              head: "Pump & Pair",
              cell: (a) =>
                `Pump ${a.pump} · ${a.side === "front" ? "Front (N1–N2)" : "Back (N3–N4)"}`,
            },
            { key: "t", head: "Timing", cell: (a) => `${a.start} – ${a.end}` },
          ]}
        />
      </Card>

      <CASettlementSheet
        handover={settling}
        open={settleId !== null}
        onOpenChange={(o) => {
          if (!o) setSettleId(null);
        }}
      />

      <AssignSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        initialPump={pick.pump}
        initialSide={pick.side}
        initialShift={shift}
        initialMode={pick.mode}
      />
    </div>
  );
}
