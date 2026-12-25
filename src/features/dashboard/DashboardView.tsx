"use client";

import * as React from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Banknote,
  CreditCard,
  Droplets,
  Fuel,
  Gauge,
  IndianRupee,
  Receipt,
  UsersRound,
  ArrowRight,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useApp } from "@/store/app-store";
import { SALES_HISTORY, TODAY } from "@/data/mock";
import {
  alerts as getAlerts,
  caAccount,
  casToday,
  dayTotals,
  drawerSummary,
  employeeName,
  tankToday,
  todayExpenses,
  totalOutstanding,
  totalStock,
} from "@/lib/domain/selectors";
import { formatClock, formatDayMonth, formatINR, formatINRCompact, formatL } from "@/lib/format";
import {
  Card,
  CardHead,
  FUEL_VAR,
  Input,
  Pill,
  SectionTitle,
  Segmented,
  Stat,
} from "@/components/shared/kit";
import { TankCard } from "@/features/stock/TankGraphic";
import { Button } from "@/components/ui/button";
import { StartDayTimeline } from "@/features/dashboard/StartDayTimeline";

type RangeKey = "today" | "7d" | "30d" | "custom";
type ChartTab = "trend" | "fuel" | "shift" | "ca" | "payment";

export function DashboardView() {
  const s = useApp();
  const [range, setRange] = React.useState<RangeKey>("7d");
  const [chartTab, setChartTab] = React.useState<ChartTab>("trend");
  const [customFrom, setCustomFrom] = React.useState(
    SALES_HISTORY[SALES_HISTORY.length - 14]?.date ?? TODAY,
  );
  const [customTo, setCustomTo] = React.useState(TODAY);

  const totals = dayTotals(s);
  const stock = totalStock(s);
  const drawer = drawerSummary(s);
  const creditOut = totalOutstanding(s);
  const expToday = todayExpenses(s);
  const activeCas = casToday(s).length;
  const activePumps = s.pumps.filter((p) => p.status === "active").length;
  const opsAlerts = getAlerts(s);

  const historySlice = React.useMemo(() => {
    const today = {
      date: TODAY,
      litres: totals.litres,
      amount: totals.amount,
      pay: { cash: totals.cash, upi: totals.upi, card: totals.card, credit: totals.credit },
      shifts: totals.byShift,
    };
    if (range === "today") return [today];
    if (range === "7d") return SALES_HISTORY.slice(-7);
    if (range === "30d") return SALES_HISTORY.slice(-30);
    return [...SALES_HISTORY, today].filter((d) => d.date >= customFrom && d.date <= customTo);
  }, [range, customFrom, customTo, totals]);

  const trendData = historySlice.map((d) => ({
    label: formatDayMonth(d.date),
    Sales: Math.round(d.amount),
    MS: Math.round(d.litres.MS),
    XP95: Math.round(d.litres.XP95),
    HSD: Math.round(d.litres.HSD),
  }));

  const fuelSummary = React.useMemo(() => {
    const acc = { MS: 0, XP95: 0, HSD: 0 };
    for (const d of historySlice) {
      acc.MS += d.litres.MS;
      acc.XP95 += d.litres.XP95;
      acc.HSD += d.litres.HSD;
    }
    return [
      { name: "MS Petrol", litres: Math.round(acc.MS), fill: FUEL_VAR.MS },
      { name: "XP95", litres: Math.round(acc.XP95), fill: FUEL_VAR.XP95 },
      { name: "HSD Diesel", litres: Math.round(acc.HSD), fill: FUEL_VAR.HSD },
    ];
  }, [historySlice]);

  const shiftSummary = React.useMemo(() => {
    const sh = [0, 0, 0];
    for (const d of historySlice) {
      sh[0]! += d.shifts[0];
      sh[1]! += d.shifts[1];
      sh[2]! += d.shifts[2];
    }
    return [
      { name: "Shift 1 (Morning)", amount: Math.round(sh[0]!) },
      { name: "Shift 2 (Evening)", amount: Math.round(sh[1]!) },
      { name: "Shift 3 (Night)", amount: Math.round(sh[2]!) },
    ];
  }, [historySlice]);

  const caPerf = React.useMemo(() => {
    return casToday(s)
      .map((id) => {
        const a = caAccount(s, id);
        return {
          name: employeeName(s, id).split(" ")[0] ?? id,
          amount: Math.round(a.sale),
          litres: Math.round(a.litres),
        };
      })
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 8);
  }, [s]);

  const paySummary = React.useMemo(() => {
    const p = { cash: 0, upi: 0, card: 0, credit: 0 };
    for (const d of historySlice) {
      p.cash += d.pay.cash;
      p.upi += d.pay.upi;
      p.card += d.pay.card;
      p.credit += d.pay.credit;
    }
    return [
      { name: "Cash", value: Math.round(p.cash), fill: "var(--chart-1)" },
      { name: "UPI", value: Math.round(p.upi), fill: "var(--chart-2)" },
      { name: "Card", value: Math.round(p.card), fill: "var(--chart-5)" },
      { name: "Credit", value: Math.round(p.credit), fill: "var(--chart-3)" },
    ];
  }, [historySlice]);

  return (
    <div className="space-y-5">
      {/* Start-of-day checklist: prices → tank dips → CA assignment → opening cash */}
      {(s.role === "owner" || s.role === "manager") && <StartDayTimeline />}

      {/* Top 8 KPI cards */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Today's Total Sales"
          value={formatINR(totals.amount)}
          sub={`MS ₹${s.prices.MS} · HSD ₹${s.prices.HSD}`}
          icon={IndianRupee}
          tone="success"
          to="/sales"
        />
        <Stat
          label="Today's Fuel Sales"
          value={formatL(totals.totalLitres)}
          sub={`MS ${Math.round(totals.litres.MS)} · HSD ${Math.round(totals.litres.HSD)}`}
          icon={Gauge}
          tone="accent"
          to="/analytics"
        />
        <Stat
          label="Total Fuel Stock"
          value={formatL(stock)}
          sub={`${Math.round((stock / 200000) * 100)}% of 2,00,000 L`}
          icon={Droplets}
          tone="primary"
          to="/stock"
        />
        <Stat
          label="Cash Available"
          value={formatINR(drawer.expected)}
          sub={`Drawer expected · ${s.deposits.filter((d) => d.status === "pending").length} pending`}
          icon={Banknote}
          tone="success"
          to="/cash"
        />
        <Stat
          label="Credit Outstanding"
          value={formatINR(creditOut)}
          sub={`${s.customers.length} credit accounts`}
          icon={CreditCard}
          tone="warning"
          to="/credit"
        />
        <Stat
          label="Today's Expenses"
          value={formatINR(expToday)}
          sub={`${s.expenses.filter((e) => e.date === TODAY).length} entries today`}
          icon={Receipt}
          tone="danger"
          to="/expenses"
        />
        <Stat
          label="Active CAs Today"
          value={activeCas}
          sub={`Shift ${s.currentShift} running`}
          icon={UsersRound}
          tone="accent"
          to="/ca"
        />
        <Stat
          label="Active Pumps"
          value={`${activePumps} / ${s.pumps.length}`}
          sub={
            activePumps < s.pumps.length
              ? `${s.pumps.length - activePumps} in maintenance`
              : "All pumps running"
          }
          icon={Fuel}
          tone={activePumps < s.pumps.length ? "warning" : "success"}
          to="/assign"
        />
      </div>

      {/* Sales analytics card */}
      <Card>
        <CardHead
          title="Sales Analytics"
          subtitle="Interactive comparison across fuels, shifts, CAs and payment modes"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Segmented
                size="sm"
                value={range}
                onChange={setRange}
                options={[
                  { value: "today", label: "Today" },
                  { value: "7d", label: "7 Days" },
                  { value: "30d", label: "30 Days" },
                  { value: "custom", label: "Custom" },
                ]}
              />
            </div>
          }
        />
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Segmented
              size="sm"
              value={chartTab}
              onChange={setChartTab}
              options={[
                { value: "trend", label: "Sales Trend" },
                { value: "fuel", label: "MS vs XP95 vs HSD" },
                { value: "shift", label: "Shift-wise" },
                { value: "ca", label: "CA Performance" },
                { value: "payment", label: "Payment Split" },
              ]}
            />
            {range === "custom" && (
              <div className="flex items-center gap-2 text-xs">
                <Input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  className="h-8 w-36 text-xs"
                />
                <span className="text-muted-foreground">to</span>
                <Input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  className="h-8 w-36 text-xs"
                />
              </div>
            )}
          </div>

          <div className="h-64 w-full">
            {chartTab === "trend" && (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis
                    tickFormatter={(v) => formatINRCompact(v)}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                    width={64}
                  />
                  <Tooltip formatter={(v: number) => [formatINR(v), "Sales"]} />
                  <Area
                    type="monotone"
                    dataKey="Sales"
                    stroke="var(--primary)"
                    fill="var(--accent)"
                    fillOpacity={0.18}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
            {chartTab === "fuel" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={fuelSummary} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis
                    tickFormatter={(v) => `${v} L`}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                    width={64}
                  />
                  <Tooltip formatter={(v: number) => [formatL(v), "Volume"]} />
                  <Bar dataKey="litres" radius={[6, 6, 0, 0]}>
                    {fuelSummary.map((e) => (
                      <Cell key={e.name} fill={e.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
            {chartTab === "shift" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={shiftSummary} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis
                    tickFormatter={(v) => formatINRCompact(v)}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                    width={64}
                  />
                  <Tooltip formatter={(v: number) => [formatINR(v), "Shift Sales"]} />
                  <Bar dataKey="amount" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
            {chartTab === "ca" && (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={caPerf} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="var(--muted-foreground)" />
                  <YAxis
                    tickFormatter={(v) => formatINRCompact(v)}
                    tick={{ fontSize: 11 }}
                    stroke="var(--muted-foreground)"
                    width={64}
                  />
                  <Tooltip formatter={(v: number) => [formatINR(v), "Today's Sale"]} />
                  <Bar dataKey="amount" fill="var(--secondary)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
            {chartTab === "payment" && (
              <div className="grid h-full items-center gap-4 sm:grid-cols-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paySummary}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={86}
                      paddingAngle={2}
                    >
                      {paySummary.map((e) => (
                        <Cell key={e.name} fill={e.fill} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(v: number) => formatINR(v)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="space-y-2 pr-4">
                  {paySummary.map((p) => (
                    <div key={p.name} className="flex items-center justify-between text-sm">
                      <span className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full"
                          style={{ backgroundColor: p.fill }}
                        />
                        {p.name}
                      </span>
                      <span className="num font-semibold">{formatINR(p.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      {/* 5 Underground Tanks Overview */}
      <div>
        <SectionTitle
          action={
            <Link
              href="/stock"
              className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
            >
              Manage tanks <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          Underground Tank Overview (2,00,000 L Capacity)
        </SectionTitle>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {s.tanks.map((tank) => (
            <TankCard key={tank.id} tank={tank} stats={tankToday(s, tank.id)} compact />
          ))}
        </div>
      </div>

      {/* Operational Alerts & Recent Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHead
            title="Operational Alerts"
            subtitle={`${opsAlerts.length} active items requiring attention`}
            action={
              <Pill tone={opsAlerts.some((a) => a.level === "danger") ? "danger" : "warning"}>
                {opsAlerts.length} open
              </Pill>
            }
          />
          <div className="divide-y">
            {opsAlerts.slice(0, 7).map((a) => (
              <Link
                key={a.id}
                href={a.to}
                className="flex items-start gap-3 px-4 py-3 hover:bg-muted/40"
              >
                <span
                  className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg ${a.level === "danger" ? "bg-danger-soft text-danger" : a.level === "warning" ? "bg-warning-soft text-warning-foreground" : "bg-accent-soft text-accent"}`}
                >
                  <AlertTriangle className="size-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-foreground">{a.title}</div>
                  <div className="truncate text-xs text-muted-foreground">{a.detail}</div>
                </div>
                <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </Card>

        <Card>
          <CardHead
            title="Recent Activity"
            subtitle="Live operational timeline for today"
            action={
              <Button variant="outline" size="sm" asChild>
                <Link href="/sales">Day Sales</Link>
              </Button>
            }
          />
          <div className="divide-y">
            {s.activity.slice(0, 8).map((a) => (
              <Link
                key={a.id}
                href={a.to}
                className="flex items-start gap-3 px-4 py-2.5 hover:bg-muted/40"
              >
                <span className="num w-16 shrink-0 pt-0.5 text-xs text-muted-foreground">
                  {formatClock(a.time.slice(11, 16))}
                </span>
                <span className="min-w-0 flex-1 text-sm text-foreground">{a.text}</span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
