"use client";

import * as React from "react";
import { Building2, Fuel, RotateCcw, Save, Settings2 } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { formatINR } from "@/lib/format";
import { Card, CardHead, Field, FuelTag, Input, PageHeader } from "@/components/shared/kit";
import { Button } from "@/components/ui/button";
import type { FuelType, ShiftId } from "@/data/types";

export function SettingsView() {
  const s = useApp();
  const [business, setBusiness] = React.useState(s.settings);
  const [prices, setPrices] = React.useState(s.prices);
  const saveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    s.updateSettings(business);
    toast.success("Business settings saved");
  };
  const savePrices = (e: React.FormEvent) => {
    e.preventDefault();
    const fuels: FuelType[] = ["MS", "XP95", "HSD"];
    if (fuels.some((fuel) => !(prices[fuel] > 0))) {
      toast.error("Fuel prices must be positive.");
      return;
    }
    for (const fuel of fuels) s.setPrice(fuel, prices[fuel]);
    toast.success("Retail fuel prices updated");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Station identity, fuel pricing, shifts and demo controls"
      />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHead
            title="Business Information"
            subtitle="Used on reports and printable statements"
            action={<Building2 className="size-5 text-primary" />}
          />
          <form id="business-form" onSubmit={saveBusiness} className="space-y-3.5 p-4">
            <Field label="Station Name">
              <Input
                value={business.name}
                onChange={(e) => setBusiness({ ...business, name: e.target.value })}
              />
            </Field>
            <Field label="Address">
              <Input
                value={business.address}
                onChange={(e) => setBusiness({ ...business, address: e.target.value })}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Phone">
                <Input
                  value={business.phone}
                  onChange={(e) => setBusiness({ ...business, phone: e.target.value })}
                />
              </Field>
              <Field label="Email">
                <Input
                  type="email"
                  value={business.email}
                  onChange={(e) => setBusiness({ ...business, email: e.target.value })}
                />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="GSTIN">
                <Input
                  value={business.gstin}
                  onChange={(e) => setBusiness({ ...business, gstin: e.target.value })}
                />
              </Field>
              <Field label="Dealer Code">
                <Input
                  value={business.dealerCode}
                  onChange={(e) => setBusiness({ ...business, dealerCode: e.target.value })}
                />
              </Field>
            </div>
            <Field label="Oil Company">
              <Input
                value={business.oilCompany}
                onChange={(e) => setBusiness({ ...business, oilCompany: e.target.value })}
              />
            </Field>
            <Button type="submit">
              <Save className="size-4" /> Save Business Details
            </Button>
          </form>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHead
              title="Retail Fuel Prices"
              subtitle="New meter sales use these per-litre rates"
              action={<Fuel className="size-5 text-primary" />}
            />
            <form onSubmit={savePrices} className="space-y-3 p-4">
              {(["MS", "XP95", "HSD"] as FuelType[]).map((fuel) => (
                <div key={fuel} className="flex items-center gap-3">
                  <FuelTag fuel={fuel} long className="min-w-24 sm:min-w-32" />
                  <Input
                    type="number"
                    min="1"
                    step="0.01"
                    value={prices[fuel]}
                    onChange={(e) => setPrices({ ...prices, [fuel]: Number(e.target.value) })}
                  />
                  <span className="w-20 shrink-0 text-right text-sm font-semibold">
                    {formatINR(prices[fuel], { decimals: true })}/L
                  </span>
                </div>
              ))}
              <Button type="submit">
                <Save className="size-4" /> Update Prices
              </Button>
            </form>
          </Card>
          <Card>
            <CardHead
              title="Shift Timings"
              subtitle="Three daily operating shifts"
              action={<Settings2 className="size-5 text-primary" />}
            />
            <div className="divide-y">
              {s.shifts.map((sh) => (
                <div
                  key={sh.id}
                  className="grid grid-cols-2 items-end gap-2 px-4 py-3 sm:grid-cols-[1fr_130px_130px]"
                >
                  <div className="col-span-2 sm:col-span-1">
                    <div className="text-sm font-medium">{sh.name}</div>
                    <div className="text-xs text-muted-foreground">Shift {sh.id}</div>
                  </div>
                  <Field label="Start">
                    <Input
                      type="time"
                      key={sh.start}
                      defaultValue={sh.start}
                      onBlur={(e) => {
                        if (!e.target.value || e.target.value === sh.start) return;
                        s.updateShift(sh.id as ShiftId, { start: e.target.value });
                        toast.success(`Shift ${sh.id} start updated`);
                      }}
                    />
                  </Field>
                  <Field label="End">
                    <Input
                      type="time"
                      key={sh.end}
                      defaultValue={sh.end}
                      onBlur={(e) => {
                        if (!e.target.value || e.target.value === sh.end) return;
                        s.updateShift(sh.id as ShiftId, { end: e.target.value });
                        toast.success(`Shift ${sh.id} end updated`);
                      }}
                    />
                  </Field>
                </div>
              ))}
            </div>
          </Card>
        </div>
      </div>
      <Card className="border-warning/50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold">Reset Demonstration Data</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Restore every screen to its original invented sample records. Your entries will be
              removed.
            </p>
          </div>
          <Button
            variant="outline"
            onClick={() => {
              s.reset();
              const restored = useApp.getState();
              setBusiness(restored.settings);
              setPrices(restored.prices);
              toast.success("Demo data restored");
            }}
          >
            <RotateCcw className="size-4" /> Reset Demo
          </Button>
        </div>
      </Card>
    </div>
  );
}
