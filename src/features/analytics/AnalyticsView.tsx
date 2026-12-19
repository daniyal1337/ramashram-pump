"use client";

import * as React from "react";
import { BarChart3, CalendarDays, Fuel, IndianRupee, TrendingUp } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/store/app-store";
import { SALES_HISTORY, TODAY } from "@/data/mock";
import { caAccount, dayTotals, pumpSaleToday } from "@/lib/domain/selectors";
import { formatDayMonth, formatINR, formatINRCompact, formatL, formatNum } from "@/lib/format";
import {
  Avatar,
  Card,
  CardHead,
  FUEL_VAR,
  PageHeader,
  Segmented,
  Stat,
} from "@/components/shared/kit";
import type { FuelType } from "@/data/types";

export function AnalyticsView() {
  const s = useApp();
  const [days, setDays] = React.useState(30);
  const [fuel, setFuel] = React.useState<"All" | FuelType>("All");
  const t = dayTotals(s);
  const history = React.useMemo(
    () => [
      ...SALES_HISTORY.slice(-days).map((d) => ({
        date: d.date,
        label: formatDayMonth(d.date),
        amount: d.amount,
        litres: d.litres,
        pay: d.pay,
        shifts: d.shifts,
        pumps: d.pumps,
        ca: d.ca,
      })),
      {
        date: TODAY,
        label: "Today",
        amount: t.amount,
        litres: t.litres,
        pay: { cash: t.cash, upi: t.upi, card: t.card, credit: t.credit },
        shifts: t.byShift,
        pumps: s.pumps.map((p) => pumpSaleToday(s, p.id).amount),
        ca: Object.fromEntries(
          s.employees.filter((e) => e.role === "CA").map((e) => [e.id, caAccount(s, e.id).sale]),
        ),
      },
    ],
    [days, s, t],
  );
  const amount = (d: (typeof history)[number]) =>
    fuel === "All" ? d.amount : d.litres[fuel] * s.prices[fuel];
  const revenue = history.reduce((a, d) => a + amount(d), 0);
  const volume = history.reduce(
    (a, d) => a + (fuel === "All" ? d.litres.MS + d.litres.XP95 + d.litres.HSD : d.litres[fuel]),
    0,
  );
  const best = history.reduce((a, d) => (amount(d) > amount(a) ? d : a), history[0]!);
  const chartData = history.map((d) => ({
    ...d,
    value: Math.round(amount(d)),
    volume: fuel === "All" ? d.litres.MS + d.litres.XP95 + d.litres.HSD : d.litres[fuel],
  }));
  const payment = [
    { name: "Cash", value: history.reduce((a, d) => a + d.pay.cash, 0) },
    { name: "UPI", value: history.reduce((a, d) => a + d.pay.upi, 0) },
    { name: "Card", value: history.reduce((a, d) => a + d.pay.card, 0) },
    { name: "Credit", value: history.reduce((a, d) => a + d.pay.credit, 0) },
  ];
  const fuelMix = (["MS", "XP95", "HSD"] as FuelType[]).map((f) => ({
    name: f,
    value: history.reduce((a, d) => a + d.litres[f], 0),
  }));
  const pumpData = s.pumps.map((p, i) => ({
    name: `P${p.id}`,
    value: history.reduce((a, d) => a + (d.pumps[i] ?? 0), 0),
  }));
  const caTotals = s.employees
    .filter((e) => e.role === "CA")
    .map((e) => ({ employee: e, value: history.reduce((a, d) => a + (d.ca[e.id] ?? 0), 0) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);
  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales Analytics"
        subtitle="Revenue, volume and operating performance across the station"
        actions={
          <Segmented
            value={days}
            onChange={setDays}
            options={[
              { value: 7, label: "7 days" },
              { value: 30, label: "30 days" },
              { value: 60, label: "60 days" },
            ]}
          />
        }
      />
      <Segmented
        value={fuel}
        onChange={setFuel}
        options={[
          { value: "All", label: "All fuels" },
          { value: "MS", label: "Petrol" },
          { value: "XP95", label: "XP95" },
          { value: "HSD", label: "Diesel" },
        ]}
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Period Revenue"
          value={formatINRCompact(revenue)}
          sub={`${days} days + today`}
          icon={IndianRupee}
          tone="primary"
        />
        <Stat
          label="Fuel Volume"
          value={formatL(volume)}
          sub={fuel === "All" ? "All three fuels" : fuel}
          icon={Fuel}
          tone="accent"
        />
        <Stat
          label="Average Daily Sale"
          value={formatINR(revenue / history.length)}
          icon={TrendingUp}
          tone="success"
        />
        <Stat
          label="Best Sales Day"
          value={formatDayMonth(best.date)}
          sub={formatINR(amount(best))}
          icon={CalendarDays}
          tone="warning"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card>
          <CardHead
            title="Revenue Trend"
            subtitle={`${fuel === "All" ? "All fuel sales" : fuel} · daily sale value`}
          />
          <div className="h-72 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="salesFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" tick={{ fontSize: 10 }} tickLine={false} minTickGap={28} />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={62}
                />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="Sale"
                  stroke="var(--accent)"
                  fill="url(#salesFill)"
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHead title="Payment Mix" subtitle="How customers paid" />
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={payment}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={52}
                  outerRadius={82}
                  paddingAngle={3}
                >
                  {["var(--chart-4)", "var(--chart-1)", "var(--chart-2)", "var(--chart-3)"].map(
                    (c) => (
                      <Cell key={c} fill={c} />
                    ),
                  )}
                </Pie>
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Legend iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead title="Fuel Volume Mix" subtitle="Litres sold in selected period" />
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart style={{ fontSize: 11 }}>
                <Pie
                  data={fuelMix}
                  dataKey="value"
                  nameKey="name"
                  outerRadius={82}
                  label={(e) => `${e.name} ${formatNum(Number(e.value) / 1000, 1)}k L`}
                >
                  {fuelMix.map((f) => (
                    <Cell key={f.name} fill={FUEL_VAR[f.name as FuelType]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v) => formatL(Number(v))} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHead title="Shift Revenue" subtitle="Morning, evening and night contribution" />
          <div className="h-64 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={[1, 2, 3].map((n) => ({
                  name: `Shift ${n}`,
                  value: history.reduce((a, d) => a + d.shifts[n - 1]!, 0),
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} tickLine={false} />
                <YAxis
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={60}
                />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="value" fill="var(--chart-2)" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
        <Card>
          <CardHead title="Pump-wise Revenue" subtitle="All six dispensing units" />
          <div className="h-64 p-3">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pumpData} layout="vertical">
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border)" />
                <XAxis
                  type="number"
                  tickFormatter={(v) => formatINRCompact(Number(v))}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={35}
                />
                <Tooltip formatter={(v) => formatINR(Number(v))} />
                <Bar dataKey="value" fill="var(--chart-1)" radius={[0, 5, 5, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
        <Card>
          <CardHead title="Top CA Performance" subtitle="Recorded historical sale attribution" />
          <div className="divide-y">
            {caTotals.map(({ employee, value }, i) => (
              <div key={employee.id} className="flex items-center gap-3 px-4 py-2.5">
                <span className="num w-4 text-xs text-muted-foreground">{i + 1}</span>
                <Avatar name={employee.name} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{employee.name}</div>
                  <div className="mt-1 h-1 rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-secondary"
                      style={{
                        width: `${caTotals[0]?.value ? (value / caTotals[0].value) * 100 : 0}%`,
                      }}
                    />
                  </div>
                </div>
                <span className="num text-sm font-semibold">{formatINRCompact(value)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
      <div className="flex items-center gap-2 rounded-lg bg-muted px-4 py-3 text-xs text-muted-foreground">
        <BarChart3 className="size-4" />
        Analytics combine the 60-day invented history with today&apos;s live meter entries.
      </div>
    </div>
  );
}
