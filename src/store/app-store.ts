"use client";

import { create } from "zustand";
import * as M from "@/data/mock";
import type {
  Activity,
  Assignment,
  AuditEntry,
  BusinessSettings,
  CACollection,
  CAHandover,
  CAHandoverReading,
  CashDenominations,
  CashDeposit,
  CreditCustomer,
  CreditTxn,
  DailyTask,
  DayClose,
  DayStart,
  DrawerTxn,
  Employee,
  Expense,
  FuelType,
  MeterRow,
  Nozzle,
  Pump,
  Purchase,
  Reading,
  Reminder,
  Role,
  Shift,
  ShiftId,
  Side,
  Supplier,
  Tank,
  TankId,
  TestingEntry,
  UploadRecord,
} from "@/data/types";
import { istNow } from "@/lib/format";
import { tankToday } from "@/lib/domain/selectors";
import { handoverNozzleCalc } from "@/lib/domain/calc";
import { remainingTesting, closingError } from "@/lib/domain/station-rules";
import type {
  Attachment,
  CASettlement,
  DigitalChannel,
  DigitalPayment,
  ShortageEntry,
  UniformRecord,
  CashDenominations as NoteCounts,
} from "@/data/types";

export interface AppData {
  role: Role;
  caSelfId: string; // the CA previewed in CA role
  currentShift: ShiftId;
  settings: BusinessSettings;
  prices: Record<FuelType, number>;
  shifts: Shift[];
  tanks: Tank[];
  pumps: Pump[];
  nozzles: Nozzle[];
  readings: Reading[];
  assignments: Assignment[];
  handovers: CAHandover[];
  employees: Employee[];
  collections: CACollection[];
  deposits: CashDeposit[];
  drawer: DrawerTxn[];
  physicalCash: number | null;
  physicalDenominations: CashDenominations | null;
  testing: TestingEntry[];
  shortages: ShortageEntry[];
  digitalPayments: DigitalPayment[];
  audit: AuditEntry[];
  customers: CreditCustomer[];
  creditTxns: CreditTxn[];
  expenses: Expense[];
  suppliers: Supplier[];
  purchases: Purchase[];
  reminders: Reminder[];
  tasks: DailyTask[];
  uploads: UploadRecord[];
  activity: Activity[];
  dayClose: DayClose;
  dayStart: DayStart;
  readNotifications: string[];
}

function initial(): AppData {
  const c = <T>(x: T): T => structuredClone(x);
  return {
    role: "owner",
    caSelfId: "ca11",
    currentShift: 2,
    settings: c(M.DEFAULT_SETTINGS),
    prices: c(M.DEFAULT_PRICES),
    shifts: c(M.DEFAULT_SHIFTS),
    tanks: c(M.TANKS),
    pumps: c(M.PUMPS),
    nozzles: c(M.NOZZLES),
    readings: c(M.READINGS),
    assignments: c(M.ASSIGNMENTS),
    handovers: c(M.HANDOVERS),
    employees: c(M.EMPLOYEES),
    collections: c(M.COLLECTIONS),
    deposits: c(M.DEPOSITS),
    drawer: c(M.DRAWER_TXNS),
    physicalCash: null,
    physicalDenominations: null,
    testing: c(M.TESTING),
    shortages: c(M.SHORTAGES),
    digitalPayments: c(M.DIGITAL_PAYMENTS),
    audit: c(M.AUDIT),
    customers: c(M.CUSTOMERS),
    creditTxns: c(M.CREDIT_TXNS),
    expenses: c(M.EXPENSES),
    suppliers: c(M.SUPPLIERS),
    purchases: c(M.PURCHASES),
    reminders: c(M.REMINDERS),
    tasks: c(M.TASKS),
    uploads: c(M.UPLOADS),
    activity: c(M.ACTIVITY),
    dayClose: c(M.DAY_CLOSE),
    dayStart: c(M.DAY_START),
    readNotifications: [],
  };
}

const round2 = (n: number) => Math.round(n * 100) / 100;

let seq = 1000;
export const uid = (p: string) => `${p}${Date.now().toString(36)}-${++seq}`;

type Result = { ok: true } | { ok: false; error: string };

interface Actions {
  set: (fn: (s: AppData) => Partial<AppData>) => void;
  log: (kind: Activity["kind"], text: string, to: string) => void;
  reset: () => void;
  setRole: (role: Role) => void;
  setCurrentShift: (s: ShiftId) => void;
  // stock
  addFuelReceipt: (p: Omit<Purchase, "id" | "time">) => void;
  setDip: (tankId: TankId, litres: number) => void;
  updateTank: (tankId: TankId, patch: Partial<Tank>) => void;
  // pumps
  setPumpStatus: (pump: number, status: Pump["status"]) => void;
  updateNozzle: (id: string, patch: Partial<Nozzle>) => void;
  assign: (a: Omit<Assignment, "id">) => Result;
  unassign: (id: string) => void;
  handoverCA: (params: {
    pump: number;
    side: Side;
    shift: ShiftId;
    /** null closes the nozzle pair: final readings are taken and no CA is assigned. */
    toCaId: string | null;
    time: string;
    end: string;
    readings: Array<{ nozzleId: string; opening: number; closing: number }>;
    note?: string;
    photo?: Attachment;
  }) => Result;
  /** Records a day's shortage; a positive amount is added to salary deductions. */
  addShortage: (e: Omit<ShortageEntry, "id">) => void;
  removeShortage: (id: string) => void;
  addDigitalPayment: (p: Omit<DigitalPayment, "id">) => void;
  removeDigitalPayment: (id: string) => void;
  /** "deducted" uniforms are added to salary deductions; "paid" ones are only recorded. */
  addUniform: (employeeId: string, u: Omit<UniformRecord, "id">) => void;
  removeUniform: (employeeId: string, id: string) => void;
  /** Closes the outgoing CA's account for a handover. Shortage goes to salary deductions. */
  settleHandover: (
    handoverId: string,
    settlement: Omit<CASettlement, "closedAt" | "closedBy">,
  ) => Result;
  // readings
  setClosing: (nozzleId: string, shift: ShiftId, value: number | null) => Result;
  /** Applies every row, or none of them if one is refused. */
  importReadings: (rows: MeterRow[]) => Result;
  confirmReading: (nozzleId: string, shift: ShiftId, confirmed: boolean) => void;
  correctReading: (
    nozzleId: string,
    shift: ShiftId,
    field: "opening" | "closing",
    value: number,
    reason: string,
  ) => void;
  addTesting: (t: Omit<TestingEntry, "id" | "time">) => void;
  setCollection: (
    caId: string,
    shift: ShiftId,
    patch: Partial<Pick<CACollection, "upi" | "card">>,
  ) => void;
  // cash
  addDeposit: (d: Omit<CashDeposit, "id">) => CashDeposit;
  /** Mid-shift cash drop: saved as a deposit with a unique drop number (receipt id). */
  addCashDrop: (d: Omit<CashDeposit, "id" | "dropNo">) => CashDeposit;
  confirmDeposit: (id: string) => void;
  addDrawerTxn: (t: Omit<DrawerTxn, "id" | "time">) => void;
  setPhysicalCash: (v: number | null, denominations?: CashDenominations | null) => void;
  // credit
  addCustomer: (c: Omit<CreditCustomer, "id">) => string;
  addCreditTxn: (t: Omit<CreditTxn, "id">) => void;
  // people
  addEmployee: (e: Omit<Employee, "id" | "empId">) => string;
  updateEmployee: (id: string, patch: Partial<Employee>) => void;
  paySalary: (id: string, amount: number, method: string, denominations?: NoteCounts) => void;
  // money out
  addExpense: (e: Omit<Expense, "id">) => void;
  addSupplier: (s: Omit<Supplier, "id">) => void;
  recordSupplierPayment: (purchaseId: string, amount: number) => void;
  // reminders & tasks
  addReminder: (r: Omit<Reminder, "id" | "done">) => void;
  toggleReminder: (id: string) => void;
  addTask: (t: Omit<DailyTask, "id" | "done" | "doneAt" | "comments" | "photos">) => void;
  toggleTask: (id: string) => void;
  commentTask: (id: string, comment: string) => void;
  addTaskPhoto: (id: string, attachment: Attachment) => void;
  // uploads
  addUpload: (u: Omit<UploadRecord, "id">) => string;
  updateUpload: (id: string, patch: Partial<UploadRecord>) => void;
  // settings
  updateSettings: (patch: Partial<BusinessSettings>) => void;
  setPrice: (fuel: FuelType, price: number) => void;
  /** Start of day, step 1: confirm today's selling price of every fuel. */
  confirmDayPrices: (prices: Record<FuelType, number>, by: string) => Result;
  /** Start of day, step 2: physical opening dip of every tank (litres). */
  saveOpeningDips: (dips: Record<TankId, number>, by: string) => Result;
  updateShift: (id: ShiftId, patch: Partial<Shift>) => void;
  closeDay: (by: string) => Result;
  markNotificationsRead: (ids: string[]) => void;
}

export type AppState = AppData & Actions;

export const useApp = create<AppState>()((set, get) => ({
  ...initial(),
  set: (fn) => set((s) => fn(s)),
  log: (kind, text, to) =>
    set((s) => ({
      activity: [{ id: uid("ac"), time: istNow().iso, kind, text, to }, ...s.activity],
    })),
  reset: () => set(initial()),
  setRole: (role) => set({ role }),
  setCurrentShift: (currentShift) => set({ currentShift }),

  addFuelReceipt: (p) => {
    const now = istNow();
    set((s) => ({
      purchases: [{ ...p, id: uid("pu"), time: now.time }, ...s.purchases],
      tanks: s.tanks.map((t) => (t.id === p.tankId ? { ...t, lastDelivery: p.date } : t)),
    }));
    const tank = get().tanks.find((t) => t.id === p.tankId);
    get().log(
      "stock",
      `${p.qty.toLocaleString("en-IN")} L ${p.fuel} added to ${tank?.name ?? p.tankId} · Tanker ${p.tanker}`,
      `/stock/${p.tankId}`,
    );
  },
  setDip: (tankId, litres) =>
    set((s) => ({
      tanks: s.tanks.map((t) =>
        t.id === tankId ? { ...t, dip: litres, dipTime: istNow().iso } : t,
      ),
    })),
  updateTank: (tankId, patch) =>
    set((s) => ({ tanks: s.tanks.map((t) => (t.id === tankId ? { ...t, ...patch } : t)) })),

  setPumpStatus: (pump, status) => {
    set((s) => ({ pumps: s.pumps.map((p) => (p.id === pump ? { ...p, status } : p)) }));
    get().log(
      "system",
      `Pump ${pump} marked ${status === "active" ? "active" : "under maintenance"}`,
      "/assign",
    );
  },
  updateNozzle: (id, patch) =>
    set((s) => ({ nozzles: s.nozzles.map((n) => (n.id === id ? { ...n, ...patch } : n)) })),

  assign: (a) => {
    const s = get();
    if (s.pumps.find((p) => p.id === a.pump)?.status !== "active")
      return { ok: false, error: "Choose an active pump." };
    if (!s.employees.some((e) => e.id === a.caId && e.role === "CA" && e.status === "active"))
      return { ok: false, error: "Choose an active CA." };
    const existing = s.assignments.find(
      (x) => x.pump === a.pump && x.side === a.side && x.shift === a.shift,
    );
    if (existing && existing.caId !== a.caId) {
      const who = s.employees.find((e) => e.id === existing.caId)?.name ?? "another CA";
      return {
        ok: false,
        error: `Pump ${a.pump} ${a.side} pair has ${who}. Change CA using meter handover.`,
      };
    }
    const ca = s.employees.find((e) => e.id === a.caId);
    set((st) => ({
      assignments: [
        ...st.assignments.filter(
          (x) => !(x.pump === a.pump && x.side === a.side && x.shift === a.shift),
        ),
        { ...a, id: uid("a") },
      ],
    }));
    get().log(
      "assign",
      `${ca?.name ?? "CA"} assigned to Pump ${a.pump} · ${a.side === "front" ? "Front" : "Back"} nozzles · Shift ${a.shift}`,
      "/assign",
    );
    return { ok: true };
  },
  unassign: (id) => set((s) => ({ assignments: s.assignments.filter((a) => a.id !== id) })),
  handoverCA: ({ pump, side, shift, toCaId, time, end, readings, note, photo }) => {
    const s = get();
    const existing = s.assignments.find(
      (x) => x.pump === pump && x.side === side && x.shift === shift,
    );
    if (!existing) return { ok: false, error: "No CA currently assigned to this nozzle pair." };
    if (existing.caId === toCaId)
      return { ok: false, error: "Select a different CA to hand over to." };
    if (
      toCaId !== null &&
      !s.employees.some((e) => e.id === toCaId && e.role === "CA" && e.status === "active")
    )
      return { ok: false, error: "Choose an active incoming CA." };
    const pairNozzles = s.nozzles.filter((n) => n.pump === pump && n.side === side);
    const calcReadings: CAHandoverReading[] = [];
    for (const n of pairNozzles) {
      const entry = readings.find((r) => r.nozzleId === n.id);
      if (!entry || !Number.isFinite(entry.opening) || !Number.isFinite(entry.closing)) {
        return { ok: false, error: `Enter valid opening and closing readings for ${n.id}.` };
      }
      if (entry.closing < entry.opening) {
        return {
          ok: false,
          error: `${n.id} closing reading cannot be less than opening (${entry.opening}).`,
        };
      }
      // With no incoming CA, sales past this reading would belong to nobody.
      const shiftClosing = s.readings.find(
        (r) => r.nozzleId === n.id && r.shift === shift,
      )?.closing;
      if (toCaId === null && shiftClosing != null && shiftClosing > entry.closing)
        return {
          ok: false,
          error: `${n.id} shift closing is already ${shiftClosing}. Enter that reading, or correct it in Sales first.`,
        };
      const previous = s.handovers
        .find((h) => h.shift === shift && h.readings.some((r) => r.nozzleId === n.id))
        ?.readings.find((r) => r.nozzleId === n.id)?.closing;
      const expectedOpening =
        previous ?? s.readings.find((r) => r.nozzleId === n.id && r.shift === shift)?.opening;
      if (expectedOpening == null || Math.abs(entry.opening - expectedOpening) > 0.001)
        return {
          ok: false,
          error: `${n.id} opening must match the previous closing reading (${expectedOpening ?? 0}).`,
        };
      const rate = s.prices[n.fuel];
      const testing = remainingTesting(s, existing.caId, n.id, shift);
      if (testing > entry.closing - entry.opening)
        return { ok: false, error: `${n.id} testing exceeds the segment's fuel volume.` };
      const { litres, amount } = handoverNozzleCalc(entry.opening, entry.closing, rate, testing);
      calcReadings.push({
        nozzleId: n.id,
        fuel: n.fuel,
        opening: entry.opening,
        closing: entry.closing,
        litres,
        rate,
        amount,
        testing,
      });
    }
    const totalLitres = Math.round(calcReadings.reduce((a, r) => a + r.litres, 0) * 100) / 100;
    const totalAmount = Math.round(calcReadings.reduce((a, r) => a + r.amount, 0) * 100) / 100;
    const handover: CAHandover = {
      id: uid("ho"),
      pump,
      side,
      shift,
      time,
      fromCaId: existing.caId,
      toCaId,
      readings: calcReadings,
      totalLitres,
      totalAmount,
      note: note?.trim() ?? "",
      ...(photo ? { photo } : {}),
    };
    const fromName = s.employees.find((e) => e.id === existing.caId)?.name ?? "CA";
    const toName =
      toCaId === null ? "No CA" : (s.employees.find((e) => e.id === toCaId)?.name ?? "CA");
    set((st) => ({
      handovers: [handover, ...st.handovers],
      assignments: [
        ...st.assignments.filter((x) => !(x.pump === pump && x.side === side && x.shift === shift)),
        ...(toCaId === null
          ? []
          : [{ id: uid("a"), caId: toCaId, pump, side, shift, start: time, end }]),
      ],
      readings: st.readings.map((r) => {
        const matched = calcReadings.find((cr) => cr.nozzleId === r.nozzleId);
        if (!matched || r.shift !== shift) return r;
        // Keep shift closing >= handover closing if shift closing was already entered
        if (r.closing != null && r.closing < matched.closing) {
          return { ...r, closing: matched.closing, confirmed: false };
        }
        if (r.shift === shift && r.closing == null)
          return { ...r, closing: matched.closing, confirmed: false };
        return r;
      }),
    }));
    // A closed pair's reading is final, so the next shift opens from it.
    if (toCaId === null)
      for (const cr of calcReadings) {
        const next = get().readings.find(
          (r) => r.nozzleId === cr.nozzleId && r.shift === shift + 1,
        );
        if (next && next.opening !== cr.closing) get().setClosing(cr.nozzleId, shift, cr.closing);
      }
    get().log(
      "assign",
      `CA handover on Pump ${pump} (${side}) · ${fromName} → ${toName} · ${totalLitres.toLocaleString("en-IN")} L (₹${totalAmount.toLocaleString("en-IN")})`,
      "/assign",
    );
    return { ok: true };
  },

  setClosing: (nozzleId, shift, value) => {
    const s = get();
    const floor =
      s.handovers
        .find((h) => h.shift === shift && h.readings.some((r) => r.nozzleId === nozzleId))
        ?.readings.find((r) => r.nozzleId === nozzleId)?.closing ??
      s.readings.find((r) => r.nozzleId === nozzleId && r.shift === shift)?.opening ??
      0;
    if (value != null && (!Number.isFinite(value) || value < floor))
      return { ok: false, error: `${nozzleId} closing cannot be less than ${floor}.` };
    set((s) => ({
      readings: s.readings.map((r) => {
        if (r.nozzleId === nozzleId && r.shift === shift)
          return { ...r, closing: value, confirmed: false };
        // next shift opening follows this closing
        if (r.nozzleId === nozzleId && r.shift === shift + 1 && value != null)
          return {
            ...r,
            opening: value,
            closing: r.closing != null && r.closing < value ? null : r.closing,
            confirmed: false,
          };
        return r;
      }),
    }));
    return { ok: true };
  },
  importReadings: (rows) => {
    const before = get().readings;
    for (const row of [...rows].sort((a, b) => a.shift - b.shift)) {
      const result = get().setClosing(row.nozzleId, row.shift, row.closing);
      if (!result.ok) {
        set({ readings: before });
        return result;
      }
    }
    get().log("reading", `Closing readings imported from CSV: ${rows.length}`, "/sales");
    return { ok: true };
  },
  confirmReading: (nozzleId, shift, confirmed) =>
    set((s) => ({
      readings: s.readings.map((r) =>
        r.nozzleId === nozzleId && r.shift === shift ? { ...r, confirmed } : r,
      ),
    })),
  correctReading: (nozzleId, shift, field, value, reason) => {
    const r = get().readings.find((x) => x.nozzleId === nozzleId && x.shift === shift);
    const by = roleName(get().role);
    set((s) => ({
      readings: s.readings.map((x) => {
        if (x.nozzleId !== nozzleId) return x;
        if (x.shift === shift) return { ...x, [field]: value };
        // next shift opening follows the corrected closing
        if (field === "closing" && x.shift === shift + 1)
          return {
            ...x,
            opening: value,
            closing: x.closing != null && x.closing < value ? null : x.closing,
            confirmed: false,
          };
        return x;
      }),
      audit: [
        {
          id: uid("au"),
          time: istNow().iso,
          nozzleId,
          shift,
          field,
          oldValue: r ? r[field] : null,
          newValue: value,
          reason,
          by,
        },
        ...s.audit,
      ],
    }));
    get().log(
      "reading",
      `${nozzleId} shift ${shift} ${field} reading corrected · ${reason}`,
      "/sales",
    );
  },
  settleHandover: (handoverId, settlement) => {
    const s = get();
    const h = s.handovers.find((x) => x.id === handoverId);
    if (!h) return { ok: false, error: "Handover not found." };
    if (h.settlement) return { ok: false, error: "This account is already closed." };
    const by = roleName(s.role);
    const closed: CASettlement = { ...settlement, closedAt: istNow().iso, closedBy: by };
    const caName = s.employees.find((e) => e.id === h.fromCaId)?.name ?? h.fromCaId;
    set((st) => ({
      handovers: st.handovers.map((x) => (x.id === handoverId ? { ...x, settlement: closed } : x)),
      shortages:
        settlement.shortage !== 0
          ? [
              ...st.shortages,
              {
                id: uid("sh"),
                employeeId: h.fromCaId,
                date: closed.closedAt.slice(0, 10),
                amount: settlement.shortage,
                source: "settlement" as const,
                note: `Pump ${h.pump} ${h.side} · S${h.shift} · ${settlement.accountType}`,
                handoverId: h.id,
              },
            ]
          : st.shortages,
      employees:
        settlement.shortage > 0
          ? st.employees.map((e) =>
              e.id === h.fromCaId
                ? { ...e, deductions: Math.round((e.deductions + settlement.shortage) * 100) / 100 }
                : e,
            )
          : st.employees,
    }));
    // Record any digital money beyond what was already logged for this CA and shift,
    // so the Digital Payments page matches the closing.
    const day = closed.closedAt.slice(0, 10);
    for (const [channel, entered] of Object.entries(settlement.digitalByChannel ?? {}) as Array<
      [DigitalChannel, number]
    >) {
      const recorded = get()
        .digitalPayments.filter(
          (p) =>
            p.caId === h.fromCaId && p.shift === h.shift && p.date === day && p.channel === channel,
        )
        .reduce((a, p) => a + p.amount, 0);
      const extra = round2(entered - recorded);
      if (extra > 0)
        get().addDigitalPayment({
          date: day,
          time: closed.closedAt.slice(11, 16),
          channel,
          amount: extra,
          shift: h.shift,
          caId: h.fromCaId,
          reference: "",
          note: `${caName} account closing`,
        });
    }
    for (const line of settlement.creditLines ?? []) {
      get().addCreditTxn({
        customerId: line.customerId,
        date: closed.closedAt.slice(0, 10),
        kind: line.kind === "sale" ? "purchase" : "payment",
        amount: line.amount,
        caId: h.fromCaId,
        pump: h.pump,
        shift: h.shift,
        // Not "Cash": that cash reaches the drawer through the CA's balance cash below.
        ...(line.kind === "recovery" ? { method: "Cash via CA" } : {}),
        ...(line.vehicle ? { vehicle: line.vehicle } : {}),
        note: `${caName} account closing · Pump ${h.pump} S${h.shift}`,
      });
    }
    if (settlement.cashPayable > 0)
      get().addDrawerTxn({
        type: "ca-cash",
        amount: settlement.cashPayable,
        note: `Balance cash from ${caName} · Pump ${h.pump} ${h.side} · S${h.shift}`,
        by,
        denominations: settlement.denominations,
      });
    get().log(
      "deposit",
      settlement.shortage > 0
        ? `${caName} account closed · shortage ₹${settlement.shortage.toLocaleString("en-IN")} added to salary deductions`
        : `${caName} account closed${settlement.shortage < 0 ? ` · excess ₹${(-settlement.shortage).toLocaleString("en-IN")}` : ""}`,
      "/assign",
    );
    return { ok: true };
  },
  addShortage: (e) =>
    set((st) => ({
      shortages: [...st.shortages, { ...e, id: uid("sh") }],
      employees:
        e.amount > 0
          ? st.employees.map((x) =>
              x.id === e.employeeId ? { ...x, deductions: round2(x.deductions + e.amount) } : x,
            )
          : st.employees,
    })),
  removeShortage: (id) =>
    set((st) => {
      const e = st.shortages.find((x) => x.id === id);
      if (!e) return {};
      return {
        shortages: st.shortages.filter((x) => x.id !== id),
        employees:
          e.amount > 0
            ? st.employees.map((x) =>
                x.id === e.employeeId
                  ? { ...x, deductions: Math.max(0, round2(x.deductions - e.amount)) }
                  : x,
              )
            : st.employees,
      };
    }),
  addDigitalPayment: (p) =>
    set((st) => ({ digitalPayments: [...st.digitalPayments, { ...p, id: uid("dp") }] })),
  removeDigitalPayment: (id) =>
    set((st) => ({ digitalPayments: st.digitalPayments.filter((x) => x.id !== id) })),
  addUniform: (employeeId, u) =>
    set((st) => ({
      employees: st.employees.map((x) =>
        x.id === employeeId
          ? {
              ...x,
              uniforms: [...(x.uniforms ?? []), { ...u, id: uid("u") }],
              deductions: u.mode === "deducted" ? round2(x.deductions + u.amount) : x.deductions,
            }
          : x,
      ),
    })),
  removeUniform: (employeeId, id) =>
    set((st) => ({
      employees: st.employees.map((x) => {
        if (x.id !== employeeId) return x;
        const u = x.uniforms?.find((y) => y.id === id);
        if (!u) return x;
        return {
          ...x,
          uniforms: (x.uniforms ?? []).filter((y) => y.id !== id),
          deductions:
            u.mode === "deducted" ? Math.max(0, round2(x.deductions - u.amount)) : x.deductions,
        };
      }),
    })),
  addTesting: (t) =>
    set((s) => ({ testing: [...s.testing, { ...t, id: uid("t"), time: istNow().iso }] })),
  setCollection: (caId, shift, patch) =>
    set((s) => {
      const has = s.collections.some((c) => c.caId === caId && c.shift === shift);
      return {
        collections: has
          ? s.collections.map((c) =>
              c.caId === caId && c.shift === shift ? { ...c, ...patch } : c,
            )
          : [...s.collections, { caId, shift, upi: 0, card: 0, ...patch }],
      };
    }),

  addDeposit: (d) => {
    const dep: CashDeposit = { ...d, id: uid("d") };
    set((s) => ({ deposits: [...s.deposits, dep] }));
    const ca = get().employees.find((e) => e.id === d.caId);
    get().log(
      "deposit",
      `₹${d.amount.toLocaleString("en-IN")} cash ${d.dropNo ? `drop ${d.dropNo}` : "deposit"} from ${ca?.name ?? "CA"} (${d.status})`,
      d.dropNo ? "/assign" : "/cash",
    );
    return dep;
  },
  addCashDrop: (d) => {
    const date = d.time.slice(0, 10); // YYYY-MM-DD
    const prefix = `CD-${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}-`;
    const used = get()
      .deposits.map((x) => x.dropNo)
      .filter((n): n is string => !!n && n.startsWith(prefix))
      .map((n) => Number(n.slice(prefix.length)) || 0);
    const dropNo = `${prefix}${String(Math.max(0, ...used) + 1).padStart(3, "0")}`;
    return get().addDeposit({ ...d, dropNo });
  },
  confirmDeposit: (id) =>
    set((s) => ({
      deposits: s.deposits.map((d) => (d.id === id ? { ...d, status: "confirmed" } : d)),
    })),
  addDrawerTxn: (t) =>
    set((s) => ({ drawer: [...s.drawer, { ...t, id: uid("dr"), time: istNow().iso }] })),
  setPhysicalCash: (physicalCash, physicalDenominations = null) =>
    set({ physicalCash, physicalDenominations }),

  addCustomer: (c) => {
    const id = uid("c");
    set((s) => ({ customers: [...s.customers, { ...c, id }] }));
    return id;
  },
  addCreditTxn: (t) => {
    const cu = get().customers.find((c) => c.id === t.customerId);
    set((s) => ({ creditTxns: [...s.creditTxns, { ...t, id: uid("ct") }] }));
    if (t.kind === "payment" && t.method === "Cash")
      get().addDrawerTxn({
        type: "add",
        amount: t.amount,
        note: `Customer payment · ${cu?.name ?? t.customerId}`,
        by: roleName(get().role),
        ...(t.denominations ? { denominations: t.denominations } : {}),
      });
    get().log(
      "credit",
      t.kind === "payment"
        ? `₹${t.amount.toLocaleString("en-IN")} payment received from ${cu?.name}`
        : `Credit sale ₹${t.amount.toLocaleString("en-IN")} to ${cu?.name}`,
      `/credit/${t.customerId}`,
    );
  },

  addEmployee: (e) => {
    const s = get();
    const isCA = e.role === "CA";
    const count = s.employees.filter((x) => (x.role === "CA") === isCA).length;
    const id = uid(isCA ? "ca" : "e");
    const empId = `RSS-${isCA ? "CA" : "EM"}-${String(101 + count + (isCA ? 0 : 20)).padStart(3, "0")}`;
    set((st) => ({ employees: [...st.employees, { ...e, id, empId }] }));
    return id;
  },
  updateEmployee: (id, patch) =>
    set((s) => ({ employees: s.employees.map((e) => (e.id === id ? { ...e, ...patch } : e)) })),
  paySalary: (id, amount, method, denominations) => {
    const now = istNow();
    set((s) => ({
      employees: s.employees.map((e) =>
        e.id === id
          ? {
              ...e,
              advance: 0,
              salaryHistory: [
                ...e.salaryHistory,
                { month: now.date.slice(0, 7), amount, paidOn: now.date, method },
              ],
            }
          : e,
      ),
    }));
    if (method === "Cash")
      get().addExpense({
        date: now.date,
        category: "Employee expenses",
        description: `Salary · ${get().employees.find((e) => e.id === id)?.name ?? id}`,
        amount,
        method: "Cash",
        paidBy: roleName(get().role),
        note: "Salary payment",
        hasReceipt: false,
        ...(denominations ? { denominations } : {}),
      });
  },

  addExpense: (e) => {
    set((s) => ({ expenses: [{ ...e, id: uid("x") }, ...s.expenses] }));
    get().log(
      "expense",
      `Expense recorded · ${e.description} ₹${e.amount.toLocaleString("en-IN")}`,
      "/expenses",
    );
  },
  addSupplier: (sp) => set((s) => ({ suppliers: [...s.suppliers, { ...sp, id: uid("s") }] })),
  recordSupplierPayment: (purchaseId, amount) =>
    set((s) => ({
      purchases: s.purchases.map((p) => {
        if (p.id !== purchaseId) return p;
        const paid = Math.min(p.amount, p.paid + amount);
        return { ...p, paid, status: paid >= p.amount ? "paid" : paid > 0 ? "partial" : "pending" };
      }),
    })),

  addReminder: (r) =>
    set((s) => ({ reminders: [...s.reminders, { ...r, id: uid("r"), done: false }] })),
  toggleReminder: (id) =>
    set((s) => ({
      reminders: s.reminders.map((r) => (r.id === id ? { ...r, done: !r.done } : r)),
    })),
  addTask: (t) =>
    set((s) => ({
      tasks: [
        ...s.tasks,
        { ...t, id: uid("k"), done: false, doneAt: null, comments: [], photos: 0 },
      ],
    })),
  toggleTask: (id) =>
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id ? { ...t, done: !t.done, doneAt: !t.done ? istNow().time : null } : t,
      ),
    })),
  commentTask: (id, comment) =>
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === id ? { ...t, comments: [...t.comments, comment] } : t)),
    })),
  addTaskPhoto: (id, attachment) =>
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === id
          ? { ...t, photos: t.photos + 1, attachments: [...(t.attachments ?? []), attachment] }
          : t,
      ),
    })),

  addUpload: (u) => {
    const id = uid("u");
    set((s) => ({ uploads: [{ ...u, id }, ...s.uploads] }));
    return id;
  },
  updateUpload: (id, patch) =>
    set((s) => ({ uploads: s.uploads.map((u) => (u.id === id ? { ...u, ...patch } : u)) })),

  updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  setPrice: (fuel, price) => set((s) => ({ prices: { ...s.prices, [fuel]: price } })),
  confirmDayPrices: (prices, by) => {
    for (const [fuel, p] of Object.entries(prices))
      if (!Number.isFinite(p) || p <= 0 || p > 500)
        return { ok: false, error: `Enter a valid price for ${fuel}.` };
    const s = get();
    const now = istNow();
    set({
      prices: { ...prices },
      dayStart: {
        ...s.dayStart,
        date: now.date,
        pricesAt: now.iso,
        pricesBy: by,
        previousPrices: s.dayStart.previousPrices ?? { ...s.prices },
      },
    });
    get().log(
      "system",
      `Today's prices set · MS ₹${prices.MS} · XP95 ₹${prices.XP95} · HSD ₹${prices.HSD}`,
      "/settings",
    );
    return { ok: true };
  },
  saveOpeningDips: (dips, by) => {
    const s = get();
    if (!s.dayStart.pricesAt) return { ok: false, error: "Confirm today's fuel prices first." };
    const variation: Partial<Record<TankId, number>> = {};
    for (const t of s.tanks) {
      const v = dips[t.id];
      if (v == null || !Number.isFinite(v) || v < 0 || v > t.capacity)
        return { ok: false, error: `Enter a dip between 0 and ${t.capacity} L for ${t.name}.` };
      variation[t.id] = round2(v - tankToday(s, t.id).book);
    }
    const now = istNow();
    set((st) => ({
      tanks: st.tanks.map((t) => ({ ...t, dip: dips[t.id], dipTime: now.iso })),
      dayStart: { ...st.dayStart, dipsAt: now.iso, dipsBy: by, dipVariation: variation },
    }));
    get().log("system", `Opening dip readings recorded for ${s.tanks.length} tanks`, "/stock");
    return { ok: true };
  },
  updateShift: (id, patch) =>
    set((s) => ({ shifts: s.shifts.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
  closeDay: (by) => {
    const error = closingError(get());
    if (error) return { ok: false, error };
    set({ dayClose: { closed: true, closedAt: istNow().iso, closedBy: by } });
    get().log("shift", "Day closing confirmed · closing summary generated", "/reports");
    return { ok: true };
  },
  markNotificationsRead: (ids) =>
    set((s) => ({ readNotifications: [...new Set([...s.readNotifications, ...ids])] })),
}));

export function roleName(role: Role): string {
  return { owner: "Owner", manager: "Rajesh Malhotra", cashier: "Harish Mehra", ca: "CA" }[role];
}
