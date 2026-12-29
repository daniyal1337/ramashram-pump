import "server-only";

import { Prisma, type FuelType } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import { assertPermission, type AuthContext } from "@/server/modules/auth/rbac";
import { ConflictError } from "@/server/utils/errors";
import { netSale } from "@/lib/domain/calc";
import { computeTankBookStock } from "@/server/modules/stock/stock.service";

function toNumber(val: Prisma.Decimal | number | null | undefined): number {
  if (val == null) return 0;
  return Number(val);
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const FUEL_LABELS: Readonly<Record<FuelType, string>> = {
  MS: "MS Petrol",
  XP95: "XP95 Petrol",
  HSD: "HSD Diesel",
  CNG: "CNG Gas",
};

const REQUIRED_SHIFTS = ["S1", "S2", "S3"] as const;

export const UNCONFIRMED_METERS_CLOSE_ERROR =
  "Confirm every active meter in all three shifts before closing the day.";

export interface DailyStatementPayload {
  stationHeader: {
    name: string;
    address: string | null;
    phone: string | null;
    gstin: string | null;
    dealerCode: string | null;
    date: string;
    dayStatus: "DRAFT" | "CLOSED";
  };
  salesSummary: {
    totalSaleAmount: number;
    totalVolumeLitres: number;
    cashSaleAmount: number;
    testingLitres: number;
    byFuel: {
      fuelType: FuelType;
      label: string;
      netLitres: number;
      rate: number;
      saleValue: number;
    }[];
    byPaymentMode: {
      cash: number;
      upi: number;
      card: number;
      credit: number;
    };
  };
  tankStock: {
    id: string;
    code: string;
    name: string;
    fuelType: FuelType;
    openingLitres: number;
    receivedLitres: number;
    soldLitres: number;
    testingLitres: number;
    bookStockLitres: number;
    physicalDipLitres: number | null;
    variationLitres: number | null;
  }[];
  caAccountability: {
    caId: string;
    name: string;
    empCode: string;
    netSale: number;
    upiPlusCard: number;
    credit: number;
    cashDeposited: number;
    balance: number;
  }[];
  cashDrawer: {
    openingCash: number;
    confirmedCaCash: number;
    cashAdded: number;
    withdrawn: number;
    bankDeposits: number;
    cashExpenses: number;
    transfers: number;
    expectedDrawerCash: number;
    physicalCash: number | null;
  };
  expensesAndCredit: {
    todayExpensesCount: number;
    todayExpensesAmount: number;
    creditSalesToday: number;
    totalCustomerOutstanding: number;
    overLimitCustomers: {
      id: string;
      name: string;
      balance: number;
      creditLimit: number;
    }[];
  };
}

export function computeExpectedDrawerCash(parts: {
  openingCash: number;
  confirmedCaCash: number;
  cashAdded: number;
  withdrawn: number;
  bankDeposits: number;
  cashExpenses: number;
  transfers: number;
}): number {
  return round2(
    parts.openingCash +
      parts.confirmedCaCash +
      parts.cashAdded +
      parts.transfers -
      parts.withdrawn -
      parts.bankDeposits -
      parts.cashExpenses,
  );
}

export function validateShiftsReadyToClose(
  shifts: ReadonlyArray<{
    shiftCode: string;
    readings: ReadonlyArray<{
      confirmedAt: Date | null;
      nozzle: { isActive: boolean };
    }>;
  }>,
): { ok: true } | { ok: false; reason: string } {
  const shiftMap = new Map(shifts.map((s) => [s.shiftCode, s]));

  for (const code of REQUIRED_SHIFTS) {
    const shift = shiftMap.get(code);
    if (!shift) {
      return { ok: false, reason: UNCONFIRMED_METERS_CLOSE_ERROR };
    }
    const activeReadings = shift.readings.filter((r) => r.nozzle.isActive);
    if (activeReadings.length === 0) {
      return { ok: false, reason: UNCONFIRMED_METERS_CLOSE_ERROR };
    }
    if (activeReadings.some((r) => r.confirmedAt === null)) {
      return { ok: false, reason: UNCONFIRMED_METERS_CLOSE_ERROR };
    }
  }

  return { ok: true };
}

function csvEscape(value: string | number | null | undefined): string {
  const str = value == null ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells: ReadonlyArray<string | number | null | undefined>): string {
  return cells.map(csvEscape).join(",");
}

export function formatDailyStatementCsv(stmt: DailyStatementPayload): string {
  const lines: string[] = [];

  // Station Header
  lines.push(csvRow(["DAILY STATEMENT"]));
  lines.push(csvRow(["Station", stmt.stationHeader.name]));
  lines.push(csvRow(["Address", stmt.stationHeader.address]));
  lines.push(csvRow(["Phone", stmt.stationHeader.phone]));
  lines.push(csvRow(["GSTIN", stmt.stationHeader.gstin]));
  lines.push(csvRow(["Dealer Code", stmt.stationHeader.dealerCode]));
  lines.push(csvRow(["Date", stmt.stationHeader.date]));
  lines.push(csvRow(["Day Status", stmt.stationHeader.dayStatus]));
  lines.push("");

  // Sales Summary
  lines.push(csvRow(["SALES SUMMARY"]));
  lines.push(csvRow(["Total Sale Amount", stmt.salesSummary.totalSaleAmount]));
  lines.push(csvRow(["Total Volume (L/KG)", stmt.salesSummary.totalVolumeLitres]));
  lines.push(csvRow(["Cash Sale Amount", stmt.salesSummary.cashSaleAmount]));
  lines.push(csvRow(["Testing Fuel (L)", stmt.salesSummary.testingLitres]));
  lines.push("");

  lines.push(csvRow(["FUEL TYPE", "LABEL", "NET QTY", "RATE", "SALE VALUE"]));
  for (const row of stmt.salesSummary.byFuel) {
    lines.push(
      csvRow([row.fuelType, row.label, row.netLitres, row.rate, row.saleValue]),
    );
  }
  lines.push("");

  lines.push(csvRow(["PAYMENT MODE", "AMOUNT"]));
  lines.push(csvRow(["Cash", stmt.salesSummary.byPaymentMode.cash]));
  lines.push(csvRow(["UPI", stmt.salesSummary.byPaymentMode.upi]));
  lines.push(csvRow(["Card", stmt.salesSummary.byPaymentMode.card]));
  lines.push(csvRow(["Credit", stmt.salesSummary.byPaymentMode.credit]));
  lines.push("");

  // Tank Stock
  lines.push(csvRow(["TANK STOCK"]));
  lines.push(
    csvRow([
      "Code",
      "Name",
      "Fuel Type",
      "Opening (L)",
      "Received (L)",
      "Sold (L)",
      "Testing (L)",
      "Book Stock (L)",
      "Physical Dip (L)",
      "Variation (L)",
    ]),
  );
  for (const tank of stmt.tankStock) {
    lines.push(
      csvRow([
        tank.code,
        tank.name,
        tank.fuelType,
        tank.openingLitres,
        tank.receivedLitres,
        tank.soldLitres,
        tank.testingLitres,
        tank.bookStockLitres,
        tank.physicalDipLitres,
        tank.variationLitres,
      ]),
    );
  }
  lines.push("");

  // CA Accountability
  lines.push(csvRow(["CA ACCOUNTABILITY"]));
  lines.push(
    csvRow([
      "Emp Code",
      "CA Name",
      "Net Sale",
      "UPI + Card",
      "Credit",
      "Cash Deposited",
      "Balance",
    ]),
  );
  for (const ca of stmt.caAccountability) {
    lines.push(
      csvRow([
        ca.empCode,
        ca.name,
        ca.netSale,
        ca.upiPlusCard,
        ca.credit,
        ca.cashDeposited,
        ca.balance,
      ]),
    );
  }
  lines.push("");

  // Cash Drawer
  lines.push(csvRow(["CASH DRAWER"]));
  lines.push(csvRow(["Opening Cash", stmt.cashDrawer.openingCash]));
  lines.push(csvRow(["Confirmed CA Cash", stmt.cashDrawer.confirmedCaCash]));
  lines.push(csvRow(["Cash Added", stmt.cashDrawer.cashAdded]));
  lines.push(csvRow(["Withdrawn", stmt.cashDrawer.withdrawn]));
  lines.push(csvRow(["Bank Deposits", stmt.cashDrawer.bankDeposits]));
  lines.push(csvRow(["Cash Expenses", stmt.cashDrawer.cashExpenses]));
  lines.push(csvRow(["Transfers", stmt.cashDrawer.transfers]));
  lines.push(csvRow(["Expected Drawer Cash", stmt.cashDrawer.expectedDrawerCash]));
  lines.push(csvRow(["Physical Cash", stmt.cashDrawer.physicalCash]));
  lines.push("");

  // Expenses & Credit
  lines.push(csvRow(["EXPENSES & CREDIT"]));
  lines.push(
    csvRow(["Today Expenses Count", stmt.expensesAndCredit.todayExpensesCount]),
  );
  lines.push(
    csvRow(["Today Expenses Amount", stmt.expensesAndCredit.todayExpensesAmount]),
  );
  lines.push(
    csvRow(["Credit Sales Today", stmt.expensesAndCredit.creditSalesToday]),
  );
  lines.push(
    csvRow([
      "Total Customer Outstanding",
      stmt.expensesAndCredit.totalCustomerOutstanding,
    ]),
  );
  lines.push("");

  if (stmt.expensesAndCredit.overLimitCustomers.length > 0) {
    lines.push(csvRow(["OVER-LIMIT CUSTOMERS"]));
    lines.push(csvRow(["Customer Name", "Balance", "Credit Limit"]));
    for (const c of stmt.expensesAndCredit.overLimitCustomers) {
      lines.push(csvRow([c.name, c.balance, c.creditLimit]));
    }
  }

  return lines.join("\n") + "\n";
}

async function resolveBusinessDate(
  stationId: string,
  requestedDate?: string,
): Promise<string> {
  if (requestedDate) return requestedDate;
  const db = getDb();
  const latest = await db.shiftInstance.findFirst({
    where: { stationId },
    orderBy: { businessDate: "desc" },
    select: { businessDate: true },
  });
  return latest ? formatDateOnly(latest.businessDate) : formatDateOnly(new Date());
}

export async function getDailyStatement(
  ctx: AuthContext,
  requestedDate?: string,
): Promise<DailyStatementPayload> {
  assertPermission(ctx, "reports:read");
  const db = getDb();
  const dateStr = await resolveBusinessDate(ctx.stationId, requestedDate);
  const businessDate = parseDateOnly(dateStr);

  const [
    station,
    shifts,
    tanks,
    deliveries,
    dips,
    drawerEntries,
    expenses,
    creditCustomers,
    todayCreditTxns,
    allCreditTxns,
    activeCas,
  ] = await Promise.all([
    db.station.findUniqueOrThrow({
      where: { id: ctx.stationId },
      select: {
        name: true,
        address: true,
        phone: true,
        gstin: true,
        dealerCode: true,
      },
    }),
    db.shiftInstance.findMany({
      where: { stationId: ctx.stationId, businessDate },
      orderBy: { shiftNumber: "asc" },
      include: {
        readings: {
          include: {
            nozzle: { select: { fuelType: true, isActive: true, tankId: true } },
            assignment: { select: { caId: true } },
          },
        },
        caSettlements: {
          select: {
            caId: true,
            upiAmount: true,
            cardAmount: true,
            creditAmount: true,
          },
        },
        caDeposits: {
          where: { status: "CONFIRMED" },
          select: { caId: true, amount: true, depositType: true },
        },
      },
    }),
    db.tank.findMany({
      where: { stationId: ctx.stationId },
      orderBy: { code: "asc" },
      select: {
        id: true,
        code: true,
        name: true,
        fuelType: true,
        openingStockLitres: true,
      },
    }),
    db.fuelDelivery.findMany({
      where: {
        tank: { stationId: ctx.stationId },
        deliveryDate: businessDate,
      },
      select: { tankId: true, qtyLitres: true },
    }),
    db.tankDip.findMany({
      where: {
        tank: { stationId: ctx.stationId },
        businessDate,
      },
      orderBy: { recordedAt: "desc" },
      select: {
        tankId: true,
        physicalDipLitres: true,
        bookStockLitres: true,
        variationLitres: true,
      },
    }),
    db.cashDrawerEntry.findMany({
      where: { stationId: ctx.stationId, businessDate },
      select: { entryType: true, amount: true },
    }),
    db.expense.findMany({
      where: { stationId: ctx.stationId, businessDate },
      select: { amount: true },
    }),
    db.creditCustomer.findMany({
      where: { stationId: ctx.stationId },
      select: {
        id: true,
        businessName: true,
        creditLimit: true,
        openingBalance: true,
      },
    }),
    db.creditTransaction.findMany({
      where: {
        customer: { stationId: ctx.stationId },
        businessDate,
        txType: "SALE",
      },
      select: { amount: true },
    }),
    db.creditTransaction.findMany({
      where: { customer: { stationId: ctx.stationId } },
      select: { customerId: true, txType: true, amount: true },
    }),
    db.employee.findMany({
      where: {
        stationId: ctx.stationId,
        role: "CA",
        status: "ACTIVE",
      },
      orderBy: { empCode: "asc" },
      select: { id: true, name: true, empCode: true },
    }),
  ]);

  const allReadings = shifts.flatMap((s) => s.readings);

  // Day status: CLOSED only when all 3 shifts exist and are CLOSED
  const dayStatus: "DRAFT" | "CLOSED" =
    shifts.length >= 3 &&
    REQUIRED_SHIFTS.every((code) =>
      shifts.some((s) => s.shiftCode === code && s.status === "CLOSED"),
    )
      ? "CLOSED"
      : "DRAFT";

  // Fuel sales summary
  const fuelBuckets = new Map<
    FuelType,
    { netLitres: number; saleValue: number; rateSum: number; rateCount: number }
  >();
  let totalTestingLitres = 0;

  for (const r of allReadings) {
    if (r.closingMeter == null) continue;
    const fuelType = r.nozzle.fuelType;
    const opening = toNumber(r.openingMeter);
    const closing = toNumber(r.closingMeter);
    const testing = toNumber(r.testingQty);
    const rate = toNumber(r.rate);
    const qty = netSale(opening, closing, testing);
    const value = round2(qty * rate);

    totalTestingLitres += testing;
    const bucket = fuelBuckets.get(fuelType) ?? {
      netLitres: 0,
      saleValue: 0,
      rateSum: 0,
      rateCount: 0,
    };
    bucket.netLitres += qty;
    bucket.saleValue += value;
    bucket.rateSum += rate;
    bucket.rateCount += 1;
    fuelBuckets.set(fuelType, bucket);
  }

  const orderedFuels: FuelType[] = ["MS", "XP95", "HSD"];
  if (fuelBuckets.has("CNG")) {
    orderedFuels.push("CNG");
  }

  const byFuel = orderedFuels.map((fuelType) => {
    const bucket = fuelBuckets.get(fuelType);
    const netLitres = round2(bucket?.netLitres ?? 0);
    const saleValue = round2(bucket?.saleValue ?? 0);
    const rate =
      bucket && bucket.rateCount > 0 ? round2(bucket.rateSum / bucket.rateCount) : 0;
    return {
      fuelType,
      label: FUEL_LABELS[fuelType],
      netLitres,
      rate,
      saleValue,
    };
  });

  const totalSaleAmount = round2(byFuel.reduce((s, r) => s + r.saleValue, 0));
  const totalVolumeLitres = round2(byFuel.reduce((s, r) => s + r.netLitres, 0));

  // Payment mode breakdown from CA settlements
  let upiTotal = 0;
  let cardTotal = 0;
  let creditTotal = 0;
  const caMap = new Map<
    string,
    { netSale: number; upiPlusCard: number; credit: number; cashDeposited: number }
  >();

  for (const shift of shifts) {
    for (const r of shift.readings) {
      if (r.closingMeter == null || !r.assignment?.caId) continue;
      const caId = r.assignment.caId;
      const qty = netSale(
        toNumber(r.openingMeter),
        toNumber(r.closingMeter),
        toNumber(r.testingQty),
      );
      const val = round2(qty * toNumber(r.rate));
      const entry = caMap.get(caId) ?? {
        netSale: 0,
        upiPlusCard: 0,
        credit: 0,
        cashDeposited: 0,
      };
      entry.netSale += val;
      caMap.set(caId, entry);
    }

    for (const st of shift.caSettlements) {
      const upi = toNumber(st.upiAmount);
      const card = toNumber(st.cardAmount);
      const credit = toNumber(st.creditAmount);
      upiTotal += upi;
      cardTotal += card;
      creditTotal += credit;

      const entry = caMap.get(st.caId) ?? {
        netSale: 0,
        upiPlusCard: 0,
        credit: 0,
        cashDeposited: 0,
      };
      entry.upiPlusCard += upi + card;
      entry.credit += credit;
      caMap.set(st.caId, entry);
    }

    for (const dep of shift.caDeposits) {
      const entry = caMap.get(dep.caId) ?? {
        netSale: 0,
        upiPlusCard: 0,
        credit: 0,
        cashDeposited: 0,
      };
      entry.cashDeposited += toNumber(dep.amount);
      caMap.set(dep.caId, entry);
    }
  }

  upiTotal = round2(upiTotal);
  cardTotal = round2(cardTotal);
  creditTotal = round2(creditTotal);
  const cashSaleAmount = round2(
    Math.max(0, totalSaleAmount - upiTotal - cardTotal - creditTotal),
  );

  // Tank stock (testing fuel deducted from sales, NOT from tank book stock)
  const receivedByTank = new Map<string, number>();
  for (const d of deliveries) {
    receivedByTank.set(
      d.tankId,
      round2((receivedByTank.get(d.tankId) ?? 0) + toNumber(d.qtyLitres)),
    );
  }

  const latestDipByTank = new Map<
    string,
    { physicalDipLitres: number; bookStockLitres: number; variationLitres: number }
  >();
  for (const dip of dips) {
    if (!latestDipByTank.has(dip.tankId)) {
      latestDipByTank.set(dip.tankId, {
        physicalDipLitres: toNumber(dip.physicalDipLitres),
        bookStockLitres: toNumber(dip.bookStockLitres),
        variationLitres: toNumber(dip.variationLitres),
      });
    }
  }

  const soldByTank = new Map<string, number>();
  const testingByTank = new Map<string, number>();
  for (const r of allReadings) {
    const tankId = r.tankId ?? r.nozzle.tankId;
    if (!tankId || r.closingMeter == null) continue;
    const testing = toNumber(r.testingQty);
    const sold = netSale(toNumber(r.openingMeter), toNumber(r.closingMeter), testing);
    soldByTank.set(tankId, round2((soldByTank.get(tankId) ?? 0) + sold));
    testingByTank.set(tankId, round2((testingByTank.get(tankId) ?? 0) + testing));
  }

  const tankStock = tanks.map((tank) => {
    const openingLitres = round2(toNumber(tank.openingStockLitres));
    const receivedLitres = round2(receivedByTank.get(tank.id) ?? 0);
    const soldLitres = round2(soldByTank.get(tank.id) ?? 0);
    const testingLitres = round2(testingByTank.get(tank.id) ?? 0);
    const bookStockLitres = computeTankBookStock(
      openingLitres,
      receivedLitres,
      soldLitres,
    );
    const dip = latestDipByTank.get(tank.id);
    const physicalDipLitres = dip ? round2(dip.physicalDipLitres) : null;
    const variationLitres =
      dip != null ? round2(dip.physicalDipLitres - bookStockLitres) : null;

    return {
      id: tank.id,
      code: tank.code,
      name: tank.name,
      fuelType: tank.fuelType,
      openingLitres,
      receivedLitres,
      soldLitres,
      testingLitres,
      bookStockLitres,
      physicalDipLitres,
      variationLitres,
    };
  });

  // CA accountability
  const caAccountability = activeCas.map((ca) => {
    const stats = caMap.get(ca.id) ?? {
      netSale: 0,
      upiPlusCard: 0,
      credit: 0,
      cashDeposited: 0,
    };
    const netSaleVal = round2(stats.netSale);
    const upiPlusCard = round2(stats.upiPlusCard);
    const credit = round2(stats.credit);
    const cashDeposited = round2(stats.cashDeposited);
    const balance = round2(netSaleVal - upiPlusCard - credit - cashDeposited);

    return {
      caId: ca.id,
      name: ca.name,
      empCode: ca.empCode,
      netSale: netSaleVal,
      upiPlusCard,
      credit,
      cashDeposited,
      balance,
    };
  });

  // Cash drawer
  let openingCash = 0;
  let confirmedCaCash = 0;
  let cashAdded = 0;
  let withdrawn = 0;
  let bankDeposits = 0;
  let cashExpenses = 0;
  let transfers = 0;

  for (const entry of drawerEntries) {
    const amt = toNumber(entry.amount);
    switch (entry.entryType) {
      case "OPENING":
        openingCash += amt;
        break;
      case "CA_CASH":
        confirmedCaCash += amt;
        break;
      case "CASH_ADDED":
      case "CREDIT_CASH_PAYMENT":
        cashAdded += amt;
        break;
      case "WITHDRAWN":
        withdrawn += amt;
        break;
      case "BANK_DEPOSIT":
        bankDeposits += amt;
        break;
      case "CASH_EXPENSE":
        cashExpenses += amt;
        break;
      case "TRANSFER_IN":
        transfers += amt;
        break;
      case "TRANSFER_OUT":
        transfers -= amt;
        break;
      case "REVERSAL":
        transfers += amt;
        break;
    }
  }

  const drawerParts = {
    openingCash: round2(openingCash),
    confirmedCaCash: round2(confirmedCaCash),
    cashAdded: round2(cashAdded),
    withdrawn: round2(withdrawn),
    bankDeposits: round2(bankDeposits),
    cashExpenses: round2(cashExpenses),
    transfers: round2(transfers),
  };
  const expectedDrawerCash = computeExpectedDrawerCash(drawerParts);

  // Expenses & Credit
  const todayExpensesCount = expenses.length;
  const todayExpensesAmount = round2(
    expenses.reduce((sum, e) => sum + toNumber(e.amount), 0),
  );
  const creditSalesToday = round2(
    todayCreditTxns.reduce((sum, t) => sum + toNumber(t.amount), 0),
  );

  const txDeltaByCustomer = new Map<string, number>();
  for (const tx of allCreditTxns) {
    const amt = toNumber(tx.amount);
    const delta = tx.txType === "SALE" ? amt : -amt;
    txDeltaByCustomer.set(
      tx.customerId,
      round2((txDeltaByCustomer.get(tx.customerId) ?? 0) + delta),
    );
  }

  let totalCustomerOutstanding = 0;
  const overLimitCustomers: {
    id: string;
    name: string;
    balance: number;
    creditLimit: number;
  }[] = [];

  for (const c of creditCustomers) {
    const balance = round2(
      toNumber(c.openingBalance) + (txDeltaByCustomer.get(c.id) ?? 0),
    );
    const creditLimit = round2(toNumber(c.creditLimit));
    totalCustomerOutstanding += balance;
    if (creditLimit > 0 && balance > creditLimit) {
      overLimitCustomers.push({
        id: c.id,
        name: c.businessName,
        balance,
        creditLimit,
      });
    }
  }

  return {
    stationHeader: {
      name: station.name,
      address: station.address,
      phone: station.phone,
      gstin: station.gstin,
      dealerCode: station.dealerCode,
      date: dateStr,
      dayStatus,
    },
    salesSummary: {
      totalSaleAmount,
      totalVolumeLitres,
      cashSaleAmount,
      testingLitres: round2(totalTestingLitres),
      byFuel,
      byPaymentMode: {
        cash: cashSaleAmount,
        upi: upiTotal,
        card: cardTotal,
        credit: creditTotal,
      },
    },
    tankStock,
    caAccountability,
    cashDrawer: {
      ...drawerParts,
      expectedDrawerCash,
      physicalCash: null,
    },
    expensesAndCredit: {
      todayExpensesCount,
      todayExpensesAmount,
      creditSalesToday,
      totalCustomerOutstanding: round2(totalCustomerOutstanding),
      overLimitCustomers,
    },
  };
}

export async function exportDailyStatementCsv(
  ctx: AuthContext,
  requestedDate?: string,
): Promise<{ filename: string; csv: string }> {
  assertPermission(ctx, "reports:export");
  const stmt = await getDailyStatement(ctx, requestedDate);
  const csv = formatDailyStatementCsv(stmt);
  return {
    filename: `daily-statement-${stmt.stationHeader.date}.csv`,
    csv,
  };
}

export async function closeDay(ctx: AuthContext, dateStr: string) {
  assertPermission(ctx, "sales:close_day");
  const db = getDb();
  const businessDate = parseDateOnly(dateStr);

  return db.$transaction(async (tx) => {
    const shifts = await tx.shiftInstance.findMany({
      where: { stationId: ctx.stationId, businessDate },
      orderBy: { shiftNumber: "asc" },
      include: {
        readings: {
          include: {
            nozzle: { select: { isActive: true } },
          },
        },
      },
    });

    const validation = validateShiftsReadyToClose(shifts);
    if (!validation.ok) {
      throw new ConflictError(validation.reason);
    }

    const beforeState = shifts.map((s) => ({
      id: s.id,
      shiftCode: s.shiftCode,
      status: s.status,
      closedAt: s.closedAt,
    }));

    const now = new Date();
    const updatedShifts = [];
    for (const shift of shifts) {
      if (shift.status === "CLOSED") {
        updatedShifts.push({
          id: shift.id,
          shiftCode: shift.shiftCode,
          status: shift.status,
          closedAt: shift.closedAt,
        });
        continue;
      }

      const updated = await tx.shiftInstance.update({
        where: { id: shift.id },
        data: {
          status: "CLOSED",
          closedAt: now,
          closedById: ctx.userId,
          version: { increment: 1 },
        },
        select: {
          id: true,
          shiftCode: true,
          status: true,
          closedAt: true,
        },
      });
      updatedShifts.push(updated);
    }

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "SHIFT_DAY",
        entityId: dateStr,
        action: "CLOSE_DAY",
        beforeState,
        afterState: updatedShifts,
      },
    });

    return {
      date: dateStr,
      dayStatus: "CLOSED" as const,
      shifts: updatedShifts,
    };
  });
}

