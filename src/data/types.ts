export type FuelType = "MS" | "XP95" | "HSD";
export type ShiftId = 1 | 2 | 3;
export type TankId = "ms1" | "ms2" | "ms3" | "xp95" | "hsd";
export type Side = "front" | "back";
export type Role = "owner" | "manager" | "cashier" | "ca";

export interface Attachment {
  name: string;
  type: string;
  size: number;
  url: string;
}

export interface Tank {
  id: TankId;
  name: string;
  fuel: FuelType;
  capacity: number;
  opening: number; // stock at start of today
  dip: number | null; // latest physical dip reading (L)
  dipTime: string | null;
  threshold: number;
  avgDaily: number;
  lastDelivery: string;
}

export interface TankHistory {
  tankId: TankId;
  date: string;
  opening: number;
  received: number;
  sold: number;
  testing: number;
  closing: number;
  dip: number;
}

export type PumpStatus = "active" | "maintenance";

export interface Pump {
  id: number; // 1..6
  row: 1 | 2;
  machineId: string;
  make: string;
  status: PumpStatus;
}

export interface Nozzle {
  id: string; // "P1-N1"
  pump: number;
  number: 1 | 2 | 3 | 4;
  side: Side;
  fuel: FuelType;
  tankId: TankId;
}

export interface Reading {
  nozzleId: string;
  shift: ShiftId;
  opening: number;
  closing: number | null;
  confirmed: boolean;
}

export interface Shift {
  id: ShiftId;
  name: string;
  start: string; // "06:00"
  end: string;
}

export interface Assignment {
  id: string;
  caId: string;
  pump: number;
  side: Side;
  shift: ShiftId;
  start: string;
  end: string;
}

export interface CAHandoverReading {
  testing?: number;
  nozzleId: string;
  fuel: FuelType;
  opening: number;
  closing: number;
  litres: number;
  rate: number;
  amount: number;
}

export interface CAHandover {
  // Testing is allocated to the CA responsible for that meter segment.
  id: string;
  pump: number;
  side: Side;
  shift: ShiftId;
  time: string; // "HH:MM"
  fromCaId: string;
  /** null when the nozzle pair was closed with no incoming CA. */
  toCaId: string | null;
  readings: CAHandoverReading[];
  totalLitres: number;
  totalAmount: number;
  note: string;
  /** Pump photo taken with the camera at handover. */
  photo?: Attachment;
  /** The outgoing CA's account settlement; the handover is "open" until this is set. */
  settlement?: CASettlement;
}

export type DigitalChannel = "paytm" | "xtraPower" | "pinelabs" | "misc";

/** A digital (non-cash) payment received at the station. */
export interface DigitalPayment {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  channel: DigitalChannel;
  amount: number;
  shift?: ShiftId;
  caId?: string;
  reference: string;
  note: string;
}

/** One day's balance shortage for an employee; positive = shortage, negative = excess. */
export interface ShortageEntry {
  id: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  amount: number;
  source: "settlement" | "manual";
  note: string;
  handoverId?: string;
}

/** A uniform given to an employee, either paid by the station or recovered from salary. */
export interface UniformRecord {
  id: string;
  date: string; // YYYY-MM-DD
  item: string;
  qty: number;
  amount: number;
  mode: "paid" | "deducted";
  note: string;
}

/** BA = Basic Account (fuel only); CA = Cashier Account (fuel plus lubes, credit and NFR). */
export type CAAccountType = "BA" | "CA";

/** Tank testing returns fuel to the tank; customer testing is measured into a customer's can. */
export type TestingKind = "tank" | "customer";

export interface SettlementTesting {
  nozzleId: string;
  kind: TestingKind;
  qty: number; // litres
}

/** One customer's udhar in a Cashier Account closing; posted to Credit / Udhar. */
export interface SettlementCreditLine {
  customerId: string;
  /** sale = udhar given (credit sale); recovery = udhar paid back. */
  kind: "sale" | "recovery";
  amount: number;
  vehicle?: string;
}

export interface CASettlement {
  accountType: CAAccountType;
  /** Digital received per channel; `digital` is their total. */
  digitalByChannel?: Record<DigitalChannel, number>;
  /** Per-customer udhar; creditSales and creditRecovery are their totals. */
  creditLines?: SettlementCreditLine[];
  testing: SettlementTesting[];
  /** Cash the CA already deposited during the shift (excludes the last balance deposit). */
  cashDeposit: number;
  digital: number;
  /** Balance cash handed over at closing, counted by notes. */
  cashPayable: number;
  denominations: CashDenominations;
  // Cashier Account only (0 for Basic Account)
  lubricantSales: number;
  creditRecovery: number;
  creditSales: number;
  nfrPuc: number;
  nfrStore: number;
  // Results at closing time
  totalLitres: number;
  salesAmount: number;
  totalDue: number;
  /** Positive = shortage (deducted from salary); negative = excess cash. */
  shortage: number;
  closedAt: string;
  closedBy: string;
}

export type DenominationKey = 500 | 200 | 100 | 50 | 20 | 10 | 5 | 2 | 1;
export type CashDenominations = Partial<Record<DenominationKey, number>>;

export type EmployeeRole = "CA" | "Cashier" | "Manager" | "Supervisor" | "Other";
export type EmployeeStatus = "active" | "on-leave" | "inactive";
export type DocStatus = "verified" | "pending" | "missing";

export interface EmpDocument {
  name: string;
  status: DocStatus;
  uploadedOn: string | null;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
}

export interface SalaryPayment {
  month: string; // "2026-10"
  amount: number;
  paidOn: string;
  method: string;
}

export interface Employee {
  id: string;
  empId: string;
  name: string;
  role: EmployeeRole;
  designation: string;
  phone: string;
  joined: string;
  status: EmployeeStatus;
  monthlySalary: number;
  daysPresent: number; // this month
  leaves: number;
  advance: number;
  deductions: number;
  incentives: number;
  bonus: number;
  salaryHistory: SalaryPayment[];
  documents: EmpDocument[];
  address: string;
  /** Person who referred or vouches for the employee (name and phone). */
  reference?: string;
  uniforms?: UniformRecord[];
  shortageHistory: number[]; // last 10 shifts, +excess / -shortage
}

export interface CACollection {
  caId: string;
  shift: ShiftId;
  upi: number;
  card: number;
}

export type DepositStatus = "pending" | "confirmed";

export interface CashDeposit {
  attachment?: Attachment;
  id: string;
  caId: string;
  shift: ShiftId;
  amount: number;
  time: string; // ISO local "YYYY-MM-DDTHH:MM"
  cashier: string;
  type: "Cash" | "Cash + Coins" | "Bank Transfer";
  remarks: string;
  status: DepositStatus;
  denominations?: CashDenominations;
  /** Unique receipt number for a mid-shift cash drop, e.g. "CD-261225-003". */
  dropNo?: string;
  pump?: number;
  side?: Side;
}

export type DrawerTxnType =
  "opening" | "ca-cash" | "add" | "withdraw" | "bank-deposit" | "expense" | "transfer";

export interface DrawerTxn {
  id: string;
  time: string;
  type: DrawerTxnType;
  amount: number; // always positive; direction from type
  note: string;
  by: string;
  denominations?: CashDenominations;
}

export interface TestingEntry {
  id: string;
  shift: ShiftId;
  nozzleId: string;
  caId: string;
  qty: number;
  reason: string;
  authorizedBy: string;
  time: string;
}

export interface AuditEntry {
  id: string;
  time: string;
  nozzleId: string;
  shift: ShiftId;
  field: "opening" | "closing";
  oldValue: number | null;
  newValue: number;
  reason: string;
  by: string;
}

export interface CreditCustomer {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  vehicles: string[];
  openingBalance: number;
  limit: number;
  since: string;
  address: string;
}

export interface CreditTxn {
  denominations?: CashDenominations;
  id: string;
  customerId: string;
  date: string;
  kind: "purchase" | "payment";
  amount: number;
  fuel?: FuelType;
  litres?: number;
  rate?: number;
  vehicle?: string;
  caId?: string;
  pump?: number;
  shift?: ShiftId;
  method?: string;
  reference?: string;
  note?: string;
}

export type ExpenseCategory =
  | "Electricity"
  | "Employee expenses"
  | "Maintenance"
  | "Cleaning"
  | "Repairs"
  | "Office expenses"
  | "Transportation"
  | "Other expenses";

export interface Expense {
  attachment?: Attachment;
  id: string;
  date: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  method: "Cash" | "UPI" | "Bank" | "Card";
  paidBy: string;
  note: string;
  hasReceipt: boolean;
  denominations?: CashDenominations;
}

export interface Supplier {
  id: string;
  name: string;
  contact: string;
  phone: string;
  type: "Fuel" | "Services";
}

export type PaymentStatus = "paid" | "pending" | "partial";

export interface Purchase {
  attachment?: Attachment;
  id: string;
  date: string;
  time: string;
  supplierId: string;
  fuel: FuelType;
  tankId: TankId;
  invoice: string;
  tanker: string;
  qty: number;
  rate: number;
  amount: number;
  paid: number;
  status: PaymentStatus;
  stockBefore: number;
  notes: string;
  hasInvoicePhoto: boolean;
}

export type ReminderCategory =
  | "Tank refill"
  | "Low fuel stock"
  | "Fuel tanker arrival"
  | "Licence renewal"
  | "Insurance renewal"
  | "Equipment maintenance"
  | "Salary payment"
  | "Customer credit collection"
  | "Pending CA settlements"
  | "Shift closing"
  | "General";

export interface Reminder {
  id: string;
  title: string;
  description: string;
  category: ReminderCategory;
  date: string;
  time: string;
  priority: "High" | "Medium" | "Low";
  recurrence: "None" | "Daily" | "Weekly" | "Monthly" | "Yearly";
  assignee: string;
  done: boolean;
}

export interface DailyTask {
  attachments?: Attachment[];
  id: string;
  title: string;
  assignee: string;
  dueTime: string;
  done: boolean;
  doneAt: string | null;
  comments: string[];
  photos: number;
}

export type UploadStatus = "imported" | "review" | "failed" | "duplicate" | "processing";

export interface MeterRow {
  nozzleId: string;
  shift: ShiftId;
  closing: number;
}

export interface UploadRecord {
  attachment?: Attachment;
  meterRows?: MeterRow[];
  id: string;
  fileName: string;
  sizeKb: number;
  kind: "Excel" | "CSV" | "PDF" | "Image";
  category: string;
  date: string;
  uploadedBy: string;
  uploadedAt: string;
  status: UploadStatus;
  rows: number;
  error: string | null;
}

export interface Activity {
  id: string;
  time: string;
  kind:
    "stock" | "assign" | "deposit" | "shift" | "credit" | "expense" | "reading" | "task" | "system";
  text: string;
  to: string;
}

export interface SalesDay {
  date: string;
  litres: Record<FuelType, number>;
  amount: number;
  pay: { cash: number; upi: number; card: number; credit: number };
  shifts: [number, number, number];
  pumps: number[];
  ca: Record<string, number>;
  expenses: number;
}

export interface BusinessSettings {
  name: string;
  address: string;
  phone: string;
  email: string;
  gstin: string;
  dealerCode: string;
  oilCompany: string;
}

/** Start-of-day checklist: prices confirmed, then opening dip of every tank. */
export interface DayStart {
  date: string; // YYYY-MM-DD the checklist belongs to
  pricesAt: string | null;
  pricesBy: string | null;
  /** Price before today's update, per fuel, for the change shown on the dashboard. */
  previousPrices: Record<FuelType, number> | null;
  dipsAt: string | null;
  dipsBy: string | null;
  /** Opening dip vs book stock at the time it was taken (L), per tank. */
  dipVariation: Partial<Record<TankId, number>>;
}

export interface DayClose {
  closed: boolean;
  closedAt: string | null;
  closedBy: string | null;
}
