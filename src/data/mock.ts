// DEMONSTRATION DATA ONLY. Names, numbers and customers are invented for the prototype
// and are not taken from Ramashram's real records.
import { addDays, istNow } from "@/lib/format";
import { breakdownAmount } from "@/lib/domain/calc";
import type {
  DigitalChannel,
  DigitalPayment,
  ShortageEntry,
  Activity,
  Assignment,
  AuditEntry,
  BusinessSettings,
  CACollection,
  CAHandover,
  CashDeposit,
  CreditCustomer,
  CreditTxn,
  DailyTask,
  DayClose,
  DayStart,
  DrawerTxn,
  Employee,
  EmpDocument,
  Expense,
  FuelType,
  Nozzle,
  Pump,
  Purchase,
  Reading,
  Reminder,
  SalesDay,
  Shift,
  ShiftId,
  Side,
  Supplier,
  Tank,
  TankHistory,
  TankId,
  TestingEntry,
  UploadRecord,
} from "./types";

function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = rng(20251110);
const between = (min: number, max: number) => min + r() * (max - min);
const round2 = (n: number) => Math.round(n * 100) / 100;

export const TODAY = istNow().date;
const t = (hhmm: string, date = TODAY) => `${date}T${hhmm}`;

export const DEFAULT_PRICES: Record<FuelType, number> = { MS: 94.77, XP95: 102.5, HSD: 87.67 };

export const DEFAULT_SETTINGS: BusinessSettings = {
  name: "Ramashram Service Station",
  address: "Mangolpuri Industrial Area, Ph-1, Delhi",
  phone: "+91 98100 00000",
  email: "accounts@ramashram.demo",
  gstin: "07AAAAA0000A1Z5",
  dealerCode: "DEMO-118204",
  oilCompany: "Indian Oil (demo)",
};

export const DEFAULT_SHIFTS: Shift[] = [
  { id: 1, name: "Shift 1 · Morning", start: "06:00", end: "14:00" },
  { id: 2, name: "Shift 2 · Evening", start: "14:00", end: "22:00" },
  { id: 3, name: "Shift 3 · Night", start: "22:00", end: "06:00" },
];

export const TANKS: Tank[] = [
  {
    id: "ms1",
    name: "MS Tank 1",
    fuel: "MS",
    capacity: 40000,
    opening: 7850,
    dip: null,
    dipTime: null,
    threshold: 8000,
    avgDaily: 2650,
    lastDelivery: TODAY,
  },
  {
    id: "ms2",
    name: "MS Tank 2",
    fuel: "MS",
    capacity: 40000,
    opening: 26840,
    dip: null,
    dipTime: null,
    threshold: 8000,
    avgDaily: 3100,
    lastDelivery: addDays(TODAY, -3),
  },
  {
    id: "ms3",
    name: "MS Tank 3",
    fuel: "MS",
    capacity: 40000,
    opening: 31260,
    dip: null,
    dipTime: null,
    threshold: 8000,
    avgDaily: 2400,
    lastDelivery: addDays(TODAY, -2),
  },
  {
    id: "xp95",
    name: "XP95 Tank",
    fuel: "XP95",
    capacity: 40000,
    opening: 9620,
    dip: null,
    dipTime: null,
    threshold: 5000,
    avgDaily: 640,
    lastDelivery: addDays(TODAY, -9),
  },
  {
    id: "hsd",
    name: "HSD Tank",
    fuel: "HSD",
    capacity: 40000,
    opening: 9450,
    dip: null,
    dipTime: null,
    threshold: 10000,
    avgDaily: 3350,
    lastDelivery: addDays(TODAY, -4),
  },
];

// Physical layout from the site plan (10.11.2025): Row 1 = pumps 1–3 (front), Row 2 = pumps 4–6.
const PUMP_PRODUCTS: Record<
  number,
  [{ fuel: FuelType; tank: TankId }, { fuel: FuelType; tank: TankId }]
> = {
  1: [
    { fuel: "MS", tank: "ms3" },
    { fuel: "HSD", tank: "hsd" },
  ],
  2: [
    { fuel: "MS", tank: "ms2" },
    { fuel: "XP95", tank: "xp95" },
  ],
  3: [
    { fuel: "MS", tank: "ms1" },
    { fuel: "HSD", tank: "hsd" },
  ],
  4: [
    { fuel: "MS", tank: "ms1" },
    { fuel: "XP95", tank: "xp95" },
  ],
  5: [
    { fuel: "MS", tank: "ms3" },
    { fuel: "MS", tank: "ms2" },
  ],
  6: [
    { fuel: "MS", tank: "ms2" },
    { fuel: "MS", tank: "ms1" },
  ],
};

export const PUMPS: Pump[] = [1, 2, 3, 4, 5, 6].map((id) => ({
  id,
  row: id <= 3 ? 1 : 2,
  machineId: `RSS-DU-0${id}`,
  make: id % 2 ? "Tokheim Quantium 510" : "Gilbarco Encore 700",
  status: id === 6 ? "maintenance" : "active",
}));

export const NOZZLES: Nozzle[] = PUMPS.flatMap((p) => {
  const [a, b] = PUMP_PRODUCTS[p.id]!;
  const make = (n: 1 | 2 | 3 | 4, side: Side, prod: { fuel: FuelType; tank: TankId }): Nozzle => ({
    id: `P${p.id}-N${n}`,
    pump: p.id,
    number: n,
    side,
    fuel: prod.fuel,
    tankId: prod.tank,
  });
  return [make(1, "front", a), make(2, "front", b), make(3, "back", a), make(4, "back", b)];
});

const NAMES_CA = [
  "Ravi Kumar",
  "Suresh Yadav",
  "Amit Singh",
  "Deepak Sharma",
  "Pankaj Tiwari",
  "Rahul Gupta",
  "Sunil Chauhan",
  "Vikas Rawat",
  "Ajay Pal",
  "Mohit Saini",
  "Rakesh Bisht",
  "Imran Khan",
  "Sandeep Negi",
  "Naveen Joshi",
];

function docs(i: number): EmpDocument[] {
  return [
    { name: "Photograph", status: "verified", uploadedOn: addDays(TODAY, -300 + i) },
    {
      name: "Aadhaar Card",
      status: i % 5 === 3 ? "pending" : "verified",
      uploadedOn: addDays(TODAY, -300 + i),
    },
    {
      name: "Address Proof",
      status: i % 4 === 1 ? "pending" : "verified",
      uploadedOn: addDays(TODAY, -280 + i),
    },
    {
      name: "Appointment Letter",
      status: i % 6 === 5 ? "missing" : "verified",
      uploadedOn: i % 6 === 5 ? null : addDays(TODAY, -290 + i),
    },
    {
      name: "Police Verification",
      status: i % 3 === 2 ? "missing" : "verified",
      uploadedOn: i % 3 === 2 ? null : addDays(TODAY, -200 + i),
    },
  ];
}

function salaryHistory(monthly: number): Employee["salaryHistory"] {
  const months = ["2026-08", "2026-09", "2026-10"];
  return months.map((m, i) => ({
    month: m,
    amount: monthly - (i === 1 ? 500 : 0),
    paidOn: `${m}-0${5 + i}`.slice(0, 10),
    method: i === 2 ? "UPI" : "Cash",
  }));
}

function emp(
  i: number,
  name: string,
  role: Employee["role"],
  designation: string,
  monthly: number,
): Employee {
  return {
    id: role === "CA" ? `ca${i + 1}` : `e${i + 1}`,
    empId: `RSS-${role === "CA" ? "CA" : "EM"}-${String(101 + i).padStart(3, "0")}`,
    name,
    role,
    designation,
    phone: `+91 9${Math.floor(between(100000000, 999999999))}`,
    joined: addDays(TODAY, -Math.floor(between(120, 1800))),
    status: role === "CA" && i === 13 ? "on-leave" : "active",
    monthlySalary: monthly,
    daysPresent: Math.floor(between(17, 22)),
    leaves: Math.floor(between(0, 3)),
    advance: i % 4 === 0 ? 2000 : 0,
    deductions: i % 7 === 3 ? 350 : 0,
    incentives: role === "CA" ? Math.round(between(2, 12)) * 100 : 0,
    bonus: 0,
    salaryHistory: salaryHistory(monthly),
    documents: docs(i),
    address: [
      "Sultanpuri, Delhi",
      "Mangolpuri, Delhi",
      "Rohini Sec-3, Delhi",
      "Nangloi, Delhi",
      "Peeragarhi, Delhi",
    ][i % 5]!,
    shortageHistory: Array.from({ length: 10 }, () =>
      r() < 0.7 ? 0 : Math.round(between(-600, 300) / 10) * 10,
    ),
  };
}

export const UNIFORM_ITEMS = ["Shirt", "Trousers", "Cap", "Jacket", "Shoes", "Full Set"] as const;

export const EMPLOYEES: Employee[] = [
  ...NAMES_CA.map((n, i) => emp(i, n, "CA", "Customer Attendant", 14500 + (i % 3) * 500)),
  emp(20, "Harish Mehra", "Cashier", "Senior Cashier", 22000),
  emp(21, "Pooja Arora", "Cashier", "Cashier", 19000),
  emp(22, "Rajesh Malhotra", "Manager", "Station Manager", 38000),
  emp(23, "Anil Bhatia", "Supervisor", "Forecourt Supervisor", 26000),
  emp(24, "Shyam Lal", "Other", "Housekeeping", 12500),
  emp(25, "Gopi Nath", "Other", "Night Security", 13500),
];

const asg = (caId: string, pump: number, side: Side, shift: ShiftId): Assignment => {
  const s = DEFAULT_SHIFTS[shift - 1]!;
  return { id: `a-${shift}-${pump}-${side}`, caId, pump, side, shift, start: s.start, end: s.end };
};

export const ASSIGNMENTS: Assignment[] = [
  asg("ca1", 1, "front", 1),
  asg("ca2", 1, "back", 1),
  asg("ca3", 2, "front", 1),
  asg("ca4", 2, "back", 1),
  asg("ca5", 3, "front", 1),
  asg("ca6", 3, "back", 1),
  asg("ca7", 4, "front", 1),
  asg("ca7", 4, "back", 1),
  asg("ca8", 5, "front", 1),
  asg("ca9", 5, "back", 1),
  asg("ca10", 6, "front", 1),
  asg("ca10", 6, "back", 1),
  asg("ca11", 1, "front", 2),
  asg("ca12", 1, "back", 2),
  asg("ca13", 2, "front", 2),
  asg("ca3", 2, "back", 2),
  asg("ca9", 3, "front", 2),
  asg("ca9", 3, "back", 2),
  asg("ca8", 4, "front", 2),
  asg("ca6", 5, "front", 2),
  asg("ca6", 5, "back", 2),
  asg("ca1", 1, "front", 3),
  asg("ca1", 1, "back", 3),
  asg("ca2", 2, "front", 3),
  asg("ca5", 3, "front", 3),
  asg("ca7", 4, "front", 3),
  asg("ca10", 5, "front", 3),
];

// Meter readings: shift 1 closed & confirmed, shift 2 running (pumps 1–3 entered), shift 3 not started.
function perShiftLitres(fuel: FuelType) {
  if (fuel === "HSD") return between(170, 330);
  if (fuel === "XP95") return between(28, 85);
  return between(120, 260);
}

export const READINGS: Reading[] = [];
for (const n of NOZZLES) {
  const open1 = round2(between(250000, 2900000));
  const s1 = round2(perShiftLitres(n.fuel));
  const close1 = round2(open1 + s1);
  READINGS.push({ nozzleId: n.id, shift: 1, opening: open1, closing: close1, confirmed: true });
  const s2 = round2(perShiftLitres(n.fuel) * 0.85);
  const enter2 = n.pump <= 3;
  READINGS.push({
    nozzleId: n.id,
    shift: 2,
    opening: close1,
    closing: enter2 ? round2(close1 + s2) : null,
    confirmed: false,
  });
  READINGS.push({
    nozzleId: n.id,
    shift: 3,
    opening: enter2 ? round2(close1 + s2) : close1,
    closing: null,
    confirmed: false,
  });
}
// Pump 6 went into maintenance during shift 2: no sale.
for (const rd of READINGS)
  if (rd.shift === 2 && rd.nozzleId.startsWith("P6")) rd.closing = rd.opening;

export const TESTING: TestingEntry[] = [
  {
    id: "t1",
    shift: 1,
    nozzleId: "P1-N1",
    caId: "ca1",
    qty: 5,
    reason: "Daily 5 L measure test",
    authorizedBy: "Anil Bhatia",
    time: t("06:20"),
  },
  {
    id: "t2",
    shift: 1,
    nozzleId: "P1-N2",
    caId: "ca1",
    qty: 5,
    reason: "Daily 5 L measure test",
    authorizedBy: "Anil Bhatia",
    time: t("06:24"),
  },
  {
    id: "t3",
    shift: 1,
    nozzleId: "P2-N2",
    caId: "ca3",
    qty: 5,
    reason: "Daily 5 L measure test",
    authorizedBy: "Anil Bhatia",
    time: t("06:31"),
  },
  {
    id: "t4",
    shift: 1,
    nozzleId: "P4-N1",
    caId: "ca7",
    qty: 5,
    reason: "Weights & Measures inspection",
    authorizedBy: "Rajesh Malhotra",
    time: t("11:10"),
  },
];

const PRICE = DEFAULT_PRICES;
function caShiftSale(caId: string, shift: ShiftId) {
  let amt = 0;
  for (const a of ASSIGNMENTS.filter((x) => x.caId === caId && x.shift === shift)) {
    for (const n of NOZZLES.filter((x) => x.pump === a.pump && x.side === a.side)) {
      const rd = READINGS.find((x) => x.nozzleId === n.id && x.shift === shift)!;
      const test = TESTING.filter((x) => x.nozzleId === n.id && x.shift === shift).reduce(
        (s, x) => s + x.qty,
        0,
      );
      if (rd.closing != null) amt += Math.max(0, rd.closing - rd.opening - test) * PRICE[n.fuel];
    }
  }
  return amt;
}

export const CUSTOMERS: CreditCustomer[] = [
  {
    id: "c1",
    name: "Shree Balaji Roadlines",
    contactPerson: "Mukesh Agarwal",
    phone: "+91 98111 20451",
    vehicles: ["DL 1LV 4521", "DL 1LV 4522", "HR 55 AK 9012"],
    openingBalance: 64200,
    limit: 150000,
    since: "2022-04-01",
    address: "Transport Nagar, Delhi",
  },
  {
    id: "c2",
    name: "Gupta Packers & Movers",
    contactPerson: "Nitin Gupta",
    phone: "+91 98730 11872",
    vehicles: ["DL 1GC 7731"],
    openingBalance: 18450,
    limit: 50000,
    since: "2023-01-15",
    address: "Peeragarhi, Delhi",
  },
  {
    id: "c3",
    name: "Yadav Tent House",
    contactPerson: "Ramesh Yadav",
    phone: "+91 99990 44120",
    vehicles: ["DL 8CQ 2290"],
    openingBalance: 9200,
    limit: 25000,
    since: "2024-02-10",
    address: "Sultanpuri, Delhi",
  },
  {
    id: "c4",
    name: "Sharma Construction Co.",
    contactPerson: "Vinod Sharma",
    phone: "+91 98100 77314",
    vehicles: ["DL 1LZ 0098", "DL 1LZ 0099"],
    openingBalance: 47800,
    limit: 60000,
    since: "2021-08-20",
    address: "Rohini Sec-16, Delhi",
  },
  {
    id: "c5",
    name: "Kapoor Tours & Travels",
    contactPerson: "Sameer Kapoor",
    phone: "+91 98914 33021",
    vehicles: ["DL 1RT 5521", "DL 1RT 5522", "DL 1RT 6610"],
    openingBalance: 31500,
    limit: 80000,
    since: "2022-11-05",
    address: "Paschim Vihar, Delhi",
  },
  {
    id: "c6",
    name: "Singh Goods Carrier",
    contactPerson: "Harpreet Singh",
    phone: "+91 98186 55409",
    vehicles: ["HR 63 E 4410"],
    openingBalance: 52100,
    limit: 50000,
    since: "2023-06-12",
    address: "Bahadurgarh, Haryana",
  },
  {
    id: "c7",
    name: "Anand Dairy Farm",
    contactPerson: "Anand Prakash",
    phone: "+91 97170 22983",
    vehicles: ["DL 1LT 3307"],
    openingBalance: 6100,
    limit: 30000,
    since: "2024-07-01",
    address: "Kanjhawala, Delhi",
  },
  {
    id: "c8",
    name: "City Public School Transport",
    contactPerson: "Mrs. Rekha Jain",
    phone: "+91 98110 90021",
    vehicles: ["DL 1PB 1101", "DL 1PB 1102", "DL 1PB 1103", "DL 1PB 1104"],
    openingBalance: 22800,
    limit: 120000,
    since: "2020-04-01",
    address: "Pitampura, Delhi",
  },
  {
    id: "c9",
    name: "Verma Brick Suppliers",
    contactPerson: "Satish Verma",
    phone: "+91 98995 11234",
    vehicles: ["DL 1LY 8812"],
    openingBalance: 15350,
    limit: 40000,
    since: "2023-09-18",
    address: "Nangloi, Delhi",
  },
];

let ctid = 0;
const ct = (c: Omit<CreditTxn, "id">): CreditTxn => ({ id: `ct${++ctid}`, ...c });

export const CREDIT_TXNS: CreditTxn[] = [
  // history
  ct({
    customerId: "c1",
    date: addDays(TODAY, -20),
    kind: "purchase",
    amount: 26301,
    fuel: "HSD",
    litres: 300,
    rate: 87.67,
    vehicle: "DL 1LV 4521",
    caId: "ca2",
    pump: 1,
    shift: 1,
  }),
  ct({
    customerId: "c1",
    date: addDays(TODAY, -12),
    kind: "payment",
    amount: 40000,
    method: "Bank Transfer (NEFT)",
    reference: "NEFT/SBIN/88123",
  }),
  ct({
    customerId: "c1",
    date: addDays(TODAY, -6),
    kind: "purchase",
    amount: 21918,
    fuel: "HSD",
    litres: 250,
    rate: 87.67,
    vehicle: "HR 55 AK 9012",
    caId: "ca6",
    pump: 3,
    shift: 2,
  }),
  ct({
    customerId: "c2",
    date: addDays(TODAY, -15),
    kind: "purchase",
    amount: 8767,
    fuel: "HSD",
    litres: 100,
    rate: 87.67,
    vehicle: "DL 1GC 7731",
    caId: "ca5",
    pump: 3,
    shift: 1,
  }),
  ct({
    customerId: "c2",
    date: addDays(TODAY, -4),
    kind: "payment",
    amount: 10000,
    method: "UPI",
    reference: "UPI/4471029913",
  }),
  ct({
    customerId: "c3",
    date: addDays(TODAY, -9),
    kind: "purchase",
    amount: 4739,
    fuel: "MS",
    litres: 50,
    rate: 94.77,
    vehicle: "DL 8CQ 2290",
    caId: "ca8",
    pump: 5,
    shift: 1,
  }),
  ct({
    customerId: "c4",
    date: addDays(TODAY, -48),
    kind: "payment",
    amount: 15000,
    method: "Cheque",
    reference: "CHQ 004512",
  }),
  ct({
    customerId: "c4",
    date: addDays(TODAY, -38),
    kind: "purchase",
    amount: 17534,
    fuel: "HSD",
    litres: 200,
    rate: 87.67,
    vehicle: "DL 1LZ 0098",
    caId: "ca2",
    pump: 1,
    shift: 1,
  }),
  ct({
    customerId: "c5",
    date: addDays(TODAY, -7),
    kind: "purchase",
    amount: 9477,
    fuel: "MS",
    litres: 100,
    rate: 94.77,
    vehicle: "DL 1RT 5521",
    caId: "ca3",
    pump: 2,
    shift: 1,
  }),
  ct({
    customerId: "c5",
    date: addDays(TODAY, -2),
    kind: "payment",
    amount: 20000,
    method: "Bank Transfer (IMPS)",
    reference: "IMPS/22981",
  }),
  ct({
    customerId: "c6",
    date: addDays(TODAY, -41),
    kind: "purchase",
    amount: 13151,
    fuel: "HSD",
    litres: 150,
    rate: 87.67,
    vehicle: "HR 63 E 4410",
    caId: "ca6",
    pump: 3,
    shift: 1,
  }),
  ct({
    customerId: "c7",
    date: addDays(TODAY, -3),
    kind: "purchase",
    amount: 2630,
    fuel: "HSD",
    litres: 30,
    rate: 87.67,
    vehicle: "DL 1LT 3307",
    caId: "ca2",
    pump: 1,
    shift: 2,
  }),
  ct({
    customerId: "c8",
    date: addDays(TODAY, -10),
    kind: "payment",
    amount: 50000,
    method: "Cheque",
    reference: "CHQ 118230",
  }),
  ct({
    customerId: "c8",
    date: addDays(TODAY, -5),
    kind: "purchase",
    amount: 35068,
    fuel: "HSD",
    litres: 400,
    rate: 87.67,
    vehicle: "DL 1PB 1102",
    caId: "ca5",
    pump: 3,
    shift: 1,
  }),
  ct({
    customerId: "c9",
    date: addDays(TODAY, -35),
    kind: "purchase",
    amount: 8767,
    fuel: "HSD",
    litres: 100,
    rate: 87.67,
    vehicle: "DL 1LY 8812",
    caId: "ca2",
    pump: 1,
    shift: 1,
  }),
  // today
  ct({
    customerId: "c1",
    date: TODAY,
    kind: "purchase",
    amount: 17534,
    fuel: "HSD",
    litres: 200,
    rate: 87.67,
    vehicle: "DL 1LV 4522",
    caId: "ca2",
    pump: 1,
    shift: 1,
  }),
  ct({
    customerId: "c5",
    date: TODAY,
    kind: "purchase",
    amount: 4739,
    fuel: "MS",
    litres: 50,
    rate: 94.77,
    vehicle: "DL 1RT 6610",
    caId: "ca3",
    pump: 2,
    shift: 1,
  }),
  ct({
    customerId: "c8",
    date: TODAY,
    kind: "purchase",
    amount: 13151,
    fuel: "HSD",
    litres: 150,
    rate: 87.67,
    vehicle: "DL 1PB 1104",
    caId: "ca6",
    pump: 3,
    shift: 1,
  }),
  ct({
    customerId: "c2",
    date: TODAY,
    kind: "payment",
    amount: 5000,
    method: "UPI",
    reference: "UPI/5520918822",
  }),
  ct({
    customerId: "c4",
    date: TODAY,
    kind: "purchase",
    amount: 8767,
    fuel: "HSD",
    litres: 100,
    rate: 87.67,
    vehicle: "DL 1LZ 0099",
    caId: "ca12",
    pump: 1,
    shift: 2,
  }),
];

function creditFor(caId: string, shift: ShiftId) {
  return CREDIT_TXNS.filter(
    (x) => x.date === TODAY && x.kind === "purchase" && x.caId === caId && x.shift === shift,
  ).reduce((s, x) => s + x.amount, 0);
}

export const COLLECTIONS: CACollection[] = [];
export const DEPOSITS: CashDeposit[] = [];
{
  let did = 0;
  let dropSeq = 0;
  const dropNo = () =>
    `CD-${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}${TODAY.slice(8, 10)}-${String(++dropSeq).padStart(3, "0")}`;
  const shift1CAs = [...new Set(ASSIGNMENTS.filter((a) => a.shift === 1).map((a) => a.caId))];
  for (const caId of shift1CAs) {
    const sale = caShiftSale(caId, 1);
    const upi = Math.round(sale * between(0.3, 0.42));
    const card = Math.round(sale * between(0.02, 0.07));
    COLLECTIONS.push({ caId, shift: 1, upi, card });
    let cash = Math.round(sale - upi - card - creditFor(caId, 1));
    if (caId === "ca4") cash -= 350; // demo shortage
    if (caId === "ca8") cash += 120; // demo excess
    const mid = Math.round((cash * 0.5) / 500) * 500;
    DEPOSITS.push({
      id: `d${++did}`,
      caId,
      shift: 1,
      amount: mid,
      time: t("10:30"),
      cashier: "Harish Mehra",
      type: "Cash",
      remarks: "Mid-shift cash drop",
      status: "confirmed",
      denominations: breakdownAmount(mid),
      dropNo: dropNo(),
      ...(() => {
        const a = ASSIGNMENTS.find((x) => x.caId === caId && x.shift === 1);
        return a ? { pump: a.pump, side: a.side } : {};
      })(),
    });
    DEPOSITS.push({
      id: `d${++did}`,
      caId,
      shift: 1,
      amount: cash - mid,
      time: t("14:10"),
      cashier: "Harish Mehra",
      type: "Cash + Coins",
      remarks: "Shift closing settlement",
      status: caId === "ca10" ? "pending" : "confirmed",
      denominations: breakdownAmount(cash - mid),
    });
  }
  for (const caId of ["ca11", "ca12", "ca13", "ca3", "ca9"]) {
    const sale = caShiftSale(caId, 2);
    COLLECTIONS.push({
      caId,
      shift: 2,
      upi: Math.round(sale * 0.33),
      card: Math.round(sale * 0.04),
    });
    const midAmt = Math.round((sale * 0.3) / 500) * 500;
    DEPOSITS.push({
      id: `d${++did}`,
      caId,
      shift: 2,
      amount: midAmt,
      time: t("18:00"),
      cashier: "Pooja Arora",
      type: "Cash",
      remarks: "Mid-shift cash drop",
      status: caId === "ca13" ? "pending" : "confirmed",
      denominations: breakdownAmount(midAmt),
      dropNo: dropNo(),
      ...(() => {
        const a = ASSIGNMENTS.find((x) => x.caId === caId && x.shift === 2);
        return a ? { pump: a.pump, side: a.side } : {};
      })(),
    });
  }
  for (const caId of ["ca8", "ca6"]) COLLECTIONS.push({ caId, shift: 2, upi: 0, card: 0 });
}

export const HANDOVERS: CAHandover[] = [];

/** Demo balance shortages for CAs from the 1st of this month to yesterday. */
export const SHORTAGES: ShortageEntry[] = (() => {
  const out: ShortageEntry[] = [];
  const day = Number(TODAY.slice(8, 10));
  const month = TODAY.slice(0, 7);
  for (const e of EMPLOYEES.filter((x) => x.role === "CA")) {
    for (let d = 1; d < day; d++) {
      if (r() > 0.18) continue;
      out.push({
        id: `sh-${e.id}-${d}`,
        employeeId: e.id,
        date: `${month}-${String(d).padStart(2, "0")}`,
        amount: Math.round(between(10, 900)),
        source: "manual",
        note: "Shift closing",
      });
    }
  }
  return out;
})();

export const DRAWER_TXNS: DrawerTxn[] = [
  {
    id: "dr1",
    time: t("06:00"),
    type: "opening",
    amount: 25000,
    note: "Opening cash carried from yesterday",
    by: "Harish Mehra",
    denominations: { 500: 26, 200: 25, 100: 40, 50: 40, 20: 30, 10: 40 },
  },
  {
    id: "dr2",
    time: t("09:15"),
    type: "add",
    amount: 5000,
    note: "Change notes & coins from bank",
    by: "Harish Mehra",
    denominations: { 100: 20, 50: 20, 20: 50, 10: 80, 5: 40 },
  },
  {
    id: "dr3",
    time: t("13:00"),
    type: "bank-deposit",
    amount: 150000,
    note: "SBI Mangolpuri — slip #44120",
    by: "Rajesh Malhotra",
    denominations: { 500: 220, 200: 150, 100: 100 },
  },
  {
    id: "dr4",
    time: t("15:40"),
    type: "withdraw",
    amount: 10000,
    note: "Owner withdrawal",
    by: "Owner",
    denominations: { 500: 16, 200: 10 },
  },
];

export const EXPENSES: Expense[] = [
  {
    id: "x1",
    date: TODAY,
    category: "Employee expenses",
    description: "Tea & snacks for staff",
    amount: 400,
    method: "Cash",
    paidBy: "Harish Mehra",
    note: "",
    hasReceipt: false,
    denominations: { 100: 4 },
  },
  {
    id: "x2",
    date: TODAY,
    category: "Repairs",
    description: "Inverter battery water top-up",
    amount: 500,
    method: "Cash",
    paidBy: "Anil Bhatia",
    note: "",
    hasReceipt: true,
    denominations: { 500: 1 },
  },
  {
    id: "x3",
    date: TODAY,
    category: "Cleaning",
    description: "Forecourt cleaning material",
    amount: 680,
    method: "Cash",
    paidBy: "Shyam Lal",
    note: "",
    hasReceipt: true,
    denominations: { 500: 1, 100: 1, 50: 1, 20: 1, 10: 1 },
  },
  {
    id: "x4",
    date: TODAY,
    category: "Office expenses",
    description: "Register & printer paper",
    amount: 230,
    method: "Cash",
    paidBy: "Harish Mehra",
    note: "",
    hasReceipt: false,
    denominations: { 100: 2, 20: 1, 10: 1 },
  },
  {
    id: "x5",
    date: addDays(TODAY, -1),
    category: "Electricity",
    description: "BSES electricity bill — Oct",
    amount: 38450,
    method: "Bank",
    paidBy: "Rajesh Malhotra",
    note: "CA no. 1520xxxx",
    hasReceipt: true,
  },
  {
    id: "x6",
    date: addDays(TODAY, -1),
    category: "Employee expenses",
    description: "Tea & snacks for staff",
    amount: 380,
    method: "Cash",
    paidBy: "Harish Mehra",
    note: "",
    hasReceipt: false,
  },
  {
    id: "x7",
    date: addDays(TODAY, -2),
    category: "Maintenance",
    description: "Dispenser filter replacement — Pump 4",
    amount: 2800,
    method: "UPI",
    paidBy: "Rajesh Malhotra",
    note: "",
    hasReceipt: true,
  },
  {
    id: "x8",
    date: addDays(TODAY, -3),
    category: "Transportation",
    description: "Cash van to bank",
    amount: 600,
    method: "Cash",
    paidBy: "Harish Mehra",
    note: "",
    hasReceipt: false,
  },
  {
    id: "x9",
    date: addDays(TODAY, -4),
    category: "Repairs",
    description: "Air machine compressor repair",
    amount: 1850,
    method: "Cash",
    paidBy: "Anil Bhatia",
    note: "",
    hasReceipt: true,
  },
  {
    id: "x10",
    date: addDays(TODAY, -6),
    category: "Other expenses",
    description: "Diwali decoration",
    amount: 3200,
    method: "Cash",
    paidBy: "Rajesh Malhotra",
    note: "",
    hasReceipt: false,
  },
  {
    id: "x11",
    date: addDays(TODAY, -9),
    category: "Maintenance",
    description: "Generator servicing",
    amount: 4500,
    method: "Bank",
    paidBy: "Rajesh Malhotra",
    note: "",
    hasReceipt: true,
  },
  {
    id: "x12",
    date: addDays(TODAY, -14),
    category: "Cleaning",
    description: "Washroom cleaning supplies",
    amount: 540,
    method: "Cash",
    paidBy: "Shyam Lal",
    note: "",
    hasReceipt: false,
  },
];

export const SUPPLIERS: Supplier[] = [
  {
    id: "s1",
    name: "IOCL Bijwasan Terminal",
    contact: "Terminal Dispatch Desk",
    phone: "+91 11 2806 0000",
    type: "Fuel",
  },
  {
    id: "s2",
    name: "IOCL Panipat Refinery Depot",
    contact: "Sales Officer — North",
    phone: "+91 180 252 0000",
    type: "Fuel",
  },
  {
    id: "s5",
    name: "Precision Dispenser Services",
    contact: "Service Engineer",
    phone: "+91 99113 87654",
    type: "Services",
  },
];

export const PURCHASES: Purchase[] = [
  {
    id: "pu1",
    date: TODAY,
    time: "05:40",
    supplierId: "s1",
    fuel: "MS",
    tankId: "ms1",
    invoice: "INV-DEMO-77120",
    tanker: "DL 1GB 4410",
    qty: 12000,
    rate: 91.42,
    amount: 1097040,
    paid: 1097040,
    status: "paid",
    stockBefore: 7850,
    notes: "Seal intact, density OK",
    hasInvoicePhoto: true,
  },
  {
    id: "pu2",
    date: addDays(TODAY, -2),
    time: "06:10",
    supplierId: "s1",
    fuel: "MS",
    tankId: "ms3",
    invoice: "INV-DEMO-76998",
    tanker: "DL 1GB 3307",
    qty: 12000,
    rate: 91.42,
    amount: 1097040,
    paid: 1097040,
    status: "paid",
    stockBefore: 21400,
    notes: "",
    hasInvoicePhoto: true,
  },
  {
    id: "pu3",
    date: addDays(TODAY, -3),
    time: "05:55",
    supplierId: "s2",
    fuel: "MS",
    tankId: "ms2",
    invoice: "INV-DEMO-76850",
    tanker: "HR 38 X 2211",
    qty: 16000,
    rate: 91.38,
    amount: 1462080,
    paid: 800000,
    status: "partial",
    stockBefore: 18100,
    notes: "",
    hasInvoicePhoto: true,
  },
  {
    id: "pu4",
    date: addDays(TODAY, -4),
    time: "07:20",
    supplierId: "s1",
    fuel: "HSD",
    tankId: "hsd",
    invoice: "INV-DEMO-76712",
    tanker: "DL 1GB 4410",
    qty: 16000,
    rate: 84.41,
    amount: 1350560,
    paid: 0,
    status: "pending",
    stockBefore: 7200,
    notes: "Payment due on credit cycle",
    hasInvoicePhoto: false,
  },
  {
    id: "pu5",
    date: addDays(TODAY, -9),
    time: "06:30",
    supplierId: "s1",
    fuel: "XP95",
    tankId: "xp95",
    invoice: "INV-DEMO-76001",
    tanker: "DL 1GB 3307",
    qty: 8000,
    rate: 98.9,
    amount: 791200,
    paid: 791200,
    status: "paid",
    stockBefore: 7400,
    notes: "",
    hasInvoicePhoto: true,
  },
];

export const REMINDERS: Reminder[] = [
  {
    id: "r1",
    title: "HSD tanker indent",
    description: "HSD below minimum. Place indent with IOCL for 16 KL.",
    category: "Tank refill",
    date: TODAY,
    time: "16:00",
    priority: "High",
    recurrence: "None",
    assignee: "Rajesh Malhotra",
    done: false,
  },
  {
    id: "r2",
    title: "XP95 tanker arrival",
    description: "Tanker DL 1GB 3307 expected with 8 KL XP95.",
    category: "Fuel tanker arrival",
    date: addDays(TODAY, 1),
    time: "06:00",
    priority: "Medium",
    recurrence: "None",
    assignee: "Anil Bhatia",
    done: false,
  },
  {
    id: "r3",
    title: "Salary disbursement",
    description: "Pay November salaries to all staff.",
    category: "Salary payment",
    date: addDays(TODAY, 8),
    time: "11:00",
    priority: "High",
    recurrence: "Monthly",
    assignee: "Owner",
    done: false,
  },
  {
    id: "r4",
    title: "Collect dues — Singh Goods Carrier",
    description: "Over credit limit; follow up for payment.",
    category: "Customer credit collection",
    date: TODAY,
    time: "12:00",
    priority: "High",
    recurrence: "None",
    assignee: "Harish Mehra",
    done: false,
  },
  {
    id: "r5",
    title: "Dispenser calibration — Pump 6",
    description: "Service engineer visit for nozzle calibration.",
    category: "Equipment maintenance",
    date: TODAY,
    time: "15:00",
    priority: "Medium",
    recurrence: "None",
    assignee: "Anil Bhatia",
    done: false,
  },
  {
    id: "r6",
    title: "PESO licence renewal",
    description: "Explosives licence renewal documents due.",
    category: "Licence renewal",
    date: addDays(TODAY, 21),
    time: "10:00",
    priority: "Medium",
    recurrence: "Yearly",
    assignee: "Owner",
    done: false,
  },
  {
    id: "r7",
    title: "Fire insurance renewal",
    description: "Policy renewal premium due.",
    category: "Insurance renewal",
    date: addDays(TODAY, 34),
    time: "10:00",
    priority: "Low",
    recurrence: "Yearly",
    assignee: "Owner",
    done: false,
  },
  {
    id: "r8",
    title: "Shift 2 closing",
    description: "Collect closing readings for all pumps by 22:15.",
    category: "Shift closing",
    date: TODAY,
    time: "22:15",
    priority: "Medium",
    recurrence: "Daily",
    assignee: "Pooja Arora",
    done: false,
  },
  {
    id: "r9",
    title: "Settle pending CA cash — Mohit Saini",
    description: "Shift 1 closing deposit awaiting confirmation.",
    category: "Pending CA settlements",
    date: TODAY,
    time: "14:30",
    priority: "High",
    recurrence: "None",
    assignee: "Harish Mehra",
    done: false,
  },
  {
    id: "r10",
    title: "Fire extinguisher refill check",
    description: "Monthly check of all 8 extinguishers.",
    category: "Equipment maintenance",
    date: addDays(TODAY, -1),
    time: "10:00",
    priority: "Low",
    recurrence: "Monthly",
    assignee: "Anil Bhatia",
    done: true,
  },
];

const task = (
  id: string,
  title: string,
  assignee: string,
  dueTime: string,
  done: boolean,
  doneAt: string | null = null,
): DailyTask => ({ id, title, assignee, dueTime, done, doneAt, comments: [], photos: 0 });
export const TASKS: DailyTask[] = [
  task("k1", "Check opening tank stock (dip)", "Anil Bhatia", "06:15", true, "06:12"),
  task("k2", "Record opening meter readings", "Anil Bhatia", "06:20", true, "06:18"),
  task("k3", "Assign CAs to all pumps", "Rajesh Malhotra", "06:00", true, "05:55"),
  task("k4", "Verify fuel delivery — MS Tank 1", "Anil Bhatia", "06:30", true, "05:58"),
  task("k5", "Check cash deposits from CAs", "Harish Mehra", "14:30", false),
  task("k6", "Verify credit transactions", "Harish Mehra", "15:00", false),
  task("k7", "Complete all shift closings", "Rajesh Malhotra", "22:30", false),
  task("k8", "Record daily expenses", "Harish Mehra", "21:00", false),
  task("k9", "Reconcile cashier cash", "Harish Mehra", "22:45", false),
  task("k10", "Generate daily report", "Rajesh Malhotra", "23:00", false),
];
TASKS[0]!.comments = ["All 5 tanks dipped. HSD looks low — indent needed."];
TASKS[3]!.photos = 1;

export const UPLOADS: UploadRecord[] = [
  {
    id: "u1",
    fileName: "daily-register-scan-yesterday.pdf",
    sizeKb: 1060,
    kind: "PDF",
    category: "Daily register",
    date: addDays(TODAY, -1),
    uploadedBy: "Rajesh Malhotra",
    uploadedAt: t("08:10"),
    status: "imported",
    rows: 28,
    error: null,
  },
  {
    id: "u2",
    fileName: "credit-ledger-oct.xlsx",
    sizeKb: 84,
    kind: "Excel",
    category: "Credit ledger",
    date: addDays(TODAY, -3),
    uploadedBy: "Harish Mehra",
    uploadedAt: t("12:40", addDays(TODAY, -3)),
    status: "imported",
    rows: 112,
    error: null,
  },
  {
    id: "u3",
    fileName: "tanker-invoice-77120.jpg",
    sizeKb: 640,
    kind: "Image",
    category: "Fuel invoice",
    date: TODAY,
    uploadedBy: "Anil Bhatia",
    uploadedAt: t("06:05"),
    status: "review",
    rows: 1,
    error: null,
  },
  {
    id: "u4",
    fileName: "meter-readings-week.csv",
    sizeKb: 12,
    kind: "CSV",
    category: "Meter readings",
    date: addDays(TODAY, -5),
    uploadedBy: "Rajesh Malhotra",
    uploadedAt: t("21:10", addDays(TODAY, -5)),
    status: "failed",
    rows: 0,
    error: "Row 14: closing reading lower than opening (P3-N2).",
  },
];

export const AUDIT: AuditEntry[] = [];

export const ACTIVITY: Activity[] = [
  {
    id: "ac1",
    time: t("05:40"),
    kind: "stock",
    text: "12,000 L MS added to MS Tank 1 · Tanker DL 1GB 4410",
    to: "/stock/ms1",
  },
  {
    id: "ac2",
    time: t("05:55"),
    kind: "assign",
    text: "Shift 1 CAs assigned to all 6 pumps",
    to: "/assign",
  },
  {
    id: "ac3",
    time: t("10:30"),
    kind: "deposit",
    text: "Mid-shift cash drops received from 10 CAs",
    to: "/cash",
  },
  {
    id: "ac4",
    time: t("13:00"),
    kind: "deposit",
    text: "₹1,50,000 deposited to SBI Mangolpuri",
    to: "/cash",
  },
  {
    id: "ac5",
    time: t("13:30"),
    kind: "system",
    text: "Pump 6 marked under maintenance",
    to: "/assign",
  },
  {
    id: "ac6",
    time: t("14:10"),
    kind: "shift",
    text: "Shift 1 closed · all 24 meters confirmed",
    to: "/sales",
  },
  {
    id: "ac7",
    time: t("14:25"),
    kind: "credit",
    text: "₹5,000 payment received from Gupta Packers & Movers",
    to: "/credit/c2",
  },
  {
    id: "ac8",
    time: t("15:05"),
    kind: "expense",
    text: "Expense recorded · Forecourt cleaning material ₹680",
    to: "/expenses",
  },
];

// 60 days of sales history (excluding today) for analytics.
const caIds = EMPLOYEES.filter((e) => e.role === "CA").map((e) => e.id);
export const SALES_HISTORY: SalesDay[] = Array.from({ length: 60 }, (_, i) => {
  const date = addDays(TODAY, -(60 - i));
  const dow = new Date(`${date}T00:00:00`).getDay();
  const weekend = dow === 0 ? 0.88 : dow === 6 ? 1.06 : 1;
  const trend = 0.92 + (i / 60) * 0.12;
  const k = weekend * trend * between(0.9, 1.1);
  const litres = {
    MS: Math.round(7600 * k),
    XP95: Math.round(560 * k * between(0.85, 1.2)),
    HSD: Math.round(3300 * k * between(0.85, 1.15)),
  };
  const amount = Math.round(
    litres.MS * PRICE.MS + litres.XP95 * PRICE.XP95 + litres.HSD * PRICE.HSD,
  );
  const upi = Math.round(amount * between(0.33, 0.4));
  const card = Math.round(amount * between(0.04, 0.07));
  const credit = Math.round(amount * between(0.04, 0.08));
  const s1 = between(0.4, 0.45);
  const s2 = between(0.38, 0.42);
  const shifts: [number, number, number] = [
    Math.round(amount * s1),
    Math.round(amount * s2),
    Math.round(amount * (1 - s1 - s2)),
  ];
  const pw = [1.15, 1.05, 1.1, 0.95, 0.9, 0.85].map((w) => w * between(0.85, 1.15));
  const pws = pw.reduce((a, b) => a + b, 0);
  const cw = caIds.map((_, j) => (j === 13 ? 0.3 : 0.7 + ((j * 37) % 10) / 15) * between(0.8, 1.2));
  const cws = cw.reduce((a, b) => a + b, 0);
  const ca: Record<string, number> = {};
  caIds.forEach((id, j) => (ca[id] = Math.round((amount * cw[j]!) / cws)));
  return {
    date,
    litres,
    amount,
    pay: { cash: amount - upi - card - credit, upi, card, credit },
    shifts,
    pumps: pw.map((w) => Math.round((amount * w) / pws)),
    ca,
    expenses: Math.round(between(900, 4500)),
  };
});

export const TANK_HISTORY: TankHistory[] = TANKS.flatMap((tk) => {
  const rows: TankHistory[] = [];
  let closing = tk.opening;
  for (let i = 1; i <= 14; i++) {
    const date = addDays(TODAY, -i);
    const sold = Math.round(tk.avgDaily * between(0.85, 1.15));
    const testing = r() < 0.5 ? 5 : 10;
    const base = closing + sold + testing;
    const lot = tk.fuel === "XP95" ? 8000 : 12000;
    const received = base > tk.capacity * 0.8 || (r() < 0.18 && base > lot + 4000) ? lot : 0;
    const opening = base - received;
    rows.push({
      tankId: tk.id,
      date,
      opening,
      received,
      sold,
      testing,
      closing,
      dip: closing + Math.round(between(-40, 25)),
    });
    closing = opening;
  }
  return rows;
});

export const DAY_CLOSE: DayClose = { closed: false, closedAt: null, closedBy: null };

export const DAY_START: DayStart = {
  date: TODAY,
  pricesAt: null,
  pricesBy: null,
  previousPrices: null,
  dipsAt: null,
  dipsBy: null,
  dipVariation: {},
};

/**
 * Demo digital payments: one total per shift and channel for the last 60 days,
 * split from each day's UPI + card, plus today's shift-1 CA collections.
 */
export const DIGITAL_PAYMENTS: DigitalPayment[] = (() => {
  const out: DigitalPayment[] = [];
  const share: Record<DigitalChannel, number> = {
    paytm: 0.6,
    xtraPower: 0.13,
    pinelabs: 0.23,
    misc: 0.04,
  };
  const shiftEnd = ["14:00", "22:00", "06:00"] as const;
  let n = 0;
  for (const day of SALES_HISTORY) {
    const digital = day.pay.upi + day.pay.card;
    day.shifts.forEach((shiftAmt, si) => {
      const shiftShare = shiftAmt / day.amount;
      for (const ch of Object.keys(share) as DigitalChannel[]) {
        const amount = Math.round(digital * shiftShare * share[ch] * between(0.8, 1.2));
        if (amount <= 0) continue;
        out.push({
          id: `dp${++n}`,
          date: day.date,
          time: shiftEnd[si]!,
          channel: ch,
          amount,
          shift: (si + 1) as ShiftId,
          reference: `Settlement S${si + 1}`,
          note: "Shift total",
        });
      }
    });
  }
  for (const c of COLLECTIONS) {
    const parts: Array<[DigitalChannel, number]> = [
      ["paytm", Math.round(c.upi * 0.82)],
      ["xtraPower", c.upi - Math.round(c.upi * 0.82)],
      ["pinelabs", c.card],
    ];
    for (const [channel, amount] of parts) {
      if (amount <= 0) continue;
      out.push({
        id: `dp${++n}`,
        date: TODAY,
        time: "14:00",
        channel,
        amount,
        shift: c.shift,
        caId: c.caId,
        reference: "",
        note: "CA collection",
      });
    }
  }
  return out;
})();
