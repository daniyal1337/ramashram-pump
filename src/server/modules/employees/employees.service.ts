import "server-only";

import { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSelfOrRoles,
  hasAnyRole,
  hasPermission,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import { ForbiddenError, NotFoundError } from "@/server/utils/errors";
import {
  REQUIRED_DOCUMENT_TYPES,
  type CaOverviewQueryInput,
  type CaProfileQueryInput,
  type CreateBalanceShortageInput,
  type CreateEmployeeInput,
  type CreateEmployeeUniformInput,
  type CreateSalaryPaymentInput,
  type EmployeesOverviewQueryInput,
  type ShortagesQueryInput,
  type UpdateEmployeeStatusInput,
  type UpdateEmployeeUniformInput,
  type UploadEmployeeDocumentInput,
  type VerifyEmployeeDocumentInput,
} from "./employees.schema";

function toNumber(val: Prisma.Decimal | number | null | undefined): number {
  if (val == null) return 0;
  return Number(val);
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

function formatDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function getCurrentDateOnly(): string {
  return formatDateOnly(new Date());
}

export function computeMonthDateRange(month: string): {
  start: Date;
  end: Date;
} {
  const [yearStr, monthStr] = month.split("-");
  const year = Number(yearStr);
  const monthIndex = Number(monthStr) - 1;
  const start = new Date(Date.UTC(year, monthIndex, 1));
  const end = new Date(Date.UTC(year, monthIndex + 1, 0));
  return { start, end };
}

export function computeAttendancePay(
  monthlyGross: number,
  daysPresent: number,
): number {
  return Math.round((monthlyGross * daysPresent) / 30);
}

export function computeReadingSales(
  reading: {
    openingMeter: Prisma.Decimal | number;
    closingMeter: Prisma.Decimal | number | null;
    testingQty: Prisma.Decimal | number;
    rate: Prisma.Decimal | number;
  },
): { qty: number; amount: number } {
  if (reading.closingMeter == null) {
    return { qty: 0, amount: 0 };
  }
  const open = toNumber(reading.openingMeter);
  const close = toNumber(reading.closingMeter);
  const testing = toNumber(reading.testingQty);
  const rate = toNumber(reading.rate);
  const netQty = Math.max(0, close - open - testing);
  return {
    qty: round2(netQty),
    amount: round2(netQty * rate),
  };
}

export function computeNetSalary(input: {
  monthlyGross: number;
  daysPresent: number;
  incentivesAndBonus: number;
  advanceAndDeductions: number;
}): {
  monthlyGross: number;
  attendancePay: number;
  incentivesAndBonus: number;
  advanceAndDeductions: number;
  netSalaryPayable: number;
} {
  const attendancePay = computeAttendancePay(
    input.monthlyGross,
    input.daysPresent,
  );
  const netSalaryPayable = round2(
    attendancePay + input.incentivesAndBonus - input.advanceAndDeductions,
  );
  return {
    monthlyGross: round2(input.monthlyGross),
    attendancePay,
    incentivesAndBonus: round2(input.incentivesAndBonus),
    advanceAndDeductions: round2(input.advanceAndDeductions),
    netSalaryPayable,
  };
}

export interface DocumentSummaryItem {
  id: string | null;
  docType: string;
  status: "verified" | "missing";
  verified: boolean;
  fileName: string | null;
  fileType: string | null;
  fileSize: number | null;
  fileUrl: string | null;
  uploadedAt: string | null;
}

export function mapEmployeeDocuments(
  docs: Array<{
    id: string;
    docType: string;
    status: "VERIFIED" | "PENDING" | "MISSING";
    verified: boolean;
    fileName: string | null;
    fileType: string | null;
    fileSize: number | null;
    fileUrl: string | null;
    uploadedAt: Date | null;
  }>,
): DocumentSummaryItem[] {
  const byType = new Map(docs.map((d) => [d.docType, d]));
  return REQUIRED_DOCUMENT_TYPES.map((docType) => {
    const found = byType.get(docType);
    if (!found) {
      return {
        id: null,
        docType,
        status: "missing",
        verified: false,
        fileName: null,
        fileType: null,
        fileSize: null,
        fileUrl: null,
        uploadedAt: null,
      };
    }
    const isVerified = found.verified || found.status === "VERIFIED";
    return {
      id: found.id,
      docType: found.docType,
      status: isVerified ? "verified" : "missing",
      verified: isVerified,
      fileName: found.fileName,
      fileType: found.fileType,
      fileSize: found.fileSize,
      fileUrl: found.fileUrl,
      uploadedAt: found.uploadedAt ? found.uploadedAt.toISOString() : null,
    };
  });
}

// ---------------------------------------------------------------------------
// 1. CA Members Overview (GET /api/ca/overview)
// ---------------------------------------------------------------------------

export async function getCaOverview(
  ctx: AuthContext,
  query: CaOverviewQueryInput,
) {
  assertPermission(ctx, "employees:read");
  const db = getDb();

  const businessDateStr = query.businessDate ?? getCurrentDateOnly();
  const businessDate = parseDateOnly(businessDateStr);

  const caWhere: Prisma.EmployeeWhereInput = {
    stationId: ctx.stationId,
    role: "CA",
  };

  if (query.search) {
    caWhere.OR = [
      { name: { contains: query.search } },
      { empCode: { contains: query.search } },
      { phone: { contains: query.search } },
    ];
  }

  const [cas, shifts] = await Promise.all([
    db.employee.findMany({
      where: caWhere,
      orderBy: [{ empCode: "asc" }],
      select: {
        id: true,
        empCode: true,
        name: true,
        phone: true,
        status: true,
        onLeave: true,
      },
    }),
    db.shiftInstance.findMany({
      where: {
        stationId: ctx.stationId,
        businessDate,
        ...(query.shiftNumber !== undefined
          ? { shiftNumber: query.shiftNumber }
          : {}),
      },
      select: {
        id: true,
        shiftNumber: true,
      },
    }),
  ]);

  const shiftIds = shifts.map((s) => s.id);
  const shiftNumberById = new Map(shifts.map((s) => [s.id, s.shiftNumber]));

  const [assignments, settlements, deposits] =
    shiftIds.length > 0
      ? await Promise.all([
          db.pumpAssignment.findMany({
            where: {
              shiftInstanceId: { in: shiftIds },
              status: { not: "CANCELLED" },
            },
            select: {
              id: true,
              caId: true,
              shiftInstanceId: true,
              side: true,
              pump: { select: { unitLabel: true } },
              readings: {
                select: {
                  openingMeter: true,
                  closingMeter: true,
                  testingQty: true,
                  rate: true,
                },
              },
            },
          }),
          db.caShiftSettlement.findMany({
            where: { shiftInstanceId: { in: shiftIds } },
            select: {
              caId: true,
              upiAmount: true,
              cardAmount: true,
              creditAmount: true,
              closingCarryBal: true,
            },
          }),
          db.caDeposit.findMany({
            where: {
              shiftInstanceId: { in: shiftIds },
              status: "CONFIRMED",
            },
            select: {
              caId: true,
              amount: true,
            },
          }),
        ])
      : [[], [], []];

  // Index by caId
  const dutyMap = new Map<
    string,
    Array<{ shiftNumber: number; unitLabel: string; side: string | null }>
  >();
  const dutyKeySet = new Set<string>();
  const saleAmountByCa = new Map<string, number>();
  const saleLitresByCa = new Map<string, number>();
  let totalPumpSideAssignments = 0;

  for (const a of assignments) {
    const shiftNumber = shiftNumberById.get(a.shiftInstanceId) ?? 0;
    const dedupeKey = `${a.caId}:${shiftNumber}:${a.pump.unitLabel}:${a.side ?? ""}`;
    if (!dutyKeySet.has(dedupeKey)) {
      dutyKeySet.add(dedupeKey);
      const list = dutyMap.get(a.caId) ?? [];
      list.push({
        shiftNumber,
        unitLabel: a.pump.unitLabel,
        side: a.side,
      });
      dutyMap.set(a.caId, list);
      totalPumpSideAssignments += 1;
    }

    for (const r of a.readings) {
      const { qty, amount } = computeReadingSales(r);
      saleLitresByCa.set(a.caId, (saleLitresByCa.get(a.caId) ?? 0) + qty);
      saleAmountByCa.set(a.caId, (saleAmountByCa.get(a.caId) ?? 0) + amount);
    }
  }

  const settlementByCa = new Map<
    string,
    { nonCash: number; closingCarryBal: number }
  >();
  for (const s of settlements) {
    const prev = settlementByCa.get(s.caId) ?? {
      nonCash: 0,
      closingCarryBal: 0,
    };
    prev.nonCash +=
      toNumber(s.upiAmount) + toNumber(s.cardAmount) + toNumber(s.creditAmount);
    prev.closingCarryBal += toNumber(s.closingCarryBal);
    settlementByCa.set(s.caId, prev);
  }

  const confirmedDepositByCa = new Map<string, number>();
  for (const d of deposits) {
    confirmedDepositByCa.set(
      d.caId,
      (confirmedDepositByCa.get(d.caId) ?? 0) + toNumber(d.amount),
    );
  }

  let assignedTodayCount = 0;
  let shiftSalesAmount = 0;
  let shiftSalesLitres = 0;
  let cashBalancePending = 0;

  const rows = cas.map((ca) => {
    const todaysDuty = dutyMap.get(ca.id) ?? [];
    if (todaysDuty.length > 0) assignedTodayCount += 1;

    const saleAmount = round2(saleAmountByCa.get(ca.id) ?? 0);
    const saleLitres = round2(saleLitresByCa.get(ca.id) ?? 0);
    const sett = settlementByCa.get(ca.id) ?? {
      nonCash: 0,
      closingCarryBal: 0,
    };
    const cashExpected = round2(Math.max(0, saleAmount - sett.nonCash));
    const deposited = round2(confirmedDepositByCa.get(ca.id) ?? 0);
    const balance = round2(
      sett.closingCarryBal !== 0
        ? sett.closingCarryBal
        : cashExpected - deposited,
    );

    shiftSalesAmount += saleAmount;
    shiftSalesLitres += saleLitres;
    if (balance > 0) {
      cashBalancePending += balance;
    }

    const effectiveStatus: "ACTIVE" | "ON_LEAVE" | "INACTIVE" = ca.onLeave
      ? "ON_LEAVE"
      : ca.status;

    return {
      id: ca.id,
      empCode: ca.empCode,
      name: ca.name,
      phone: ca.phone,
      status: effectiveStatus,
      todaysDuty,
      saleAmount,
      cashExpected,
      balance,
    };
  });

  return {
    businessDate: businessDateStr,
    shiftNumber: query.shiftNumber ?? null,
    summary: {
      totalCas: rows.length,
      assignedTodayCount,
      totalPumpSideAssignments,
      shiftSalesAmount: round2(shiftSalesAmount),
      shiftSalesLitres: round2(shiftSalesLitres),
      cashBalancePending: round2(cashBalancePending),
    },
    rows,
  };
}

// ---------------------------------------------------------------------------
// 2. CA Profile & Daily Settlement Detail (GET /api/ca/[id])
// ---------------------------------------------------------------------------

export async function getCaProfileDetail(
  ctx: AuthContext,
  employeeId: string,
  query: CaProfileQueryInput,
) {
  if (!hasPermission(ctx.role, "employees:read") && !hasPermission(ctx.role, "ca:read_self")) {
    throw new ForbiddenError("You lack permission to view employee profiles.");
  }
  assertSelfOrRoles(ctx, employeeId, ["OWNER", "MANAGER"]);

  const db = getDb();
  const businessDateStr = query.businessDate ?? getCurrentDateOnly();
  const businessDate = parseDateOnly(businessDateStr);
  const month = query.month ?? businessDateStr.slice(0, 7);
  const { start: monthStart, end: monthEnd } = computeMonthDateRange(month);

  const employee = await db.employee.findFirst({
    where: {
      id: employeeId,
      stationId: ctx.stationId,
    },
    include: {
      documents: true,
      uniformItems: {
        orderBy: { issuedAt: "desc" },
      },
    },
  });

  if (!employee) {
    throw new NotFoundError("Employee not found.");
  }

  const [
    attendanceRecords,
    payrollAdjustments,
    salaryPayments,
    todayShifts,
    recentSettlements,
    allDeductions,
  ] = await Promise.all([
    db.attendanceRecord.findMany({
      where: {
        employeeId,
        date: { gte: monthStart, lte: monthEnd },
      },
      select: { status: true },
    }),
    db.payrollAdjustment.findMany({
      where: { employeeId, month },
      orderBy: { createdAt: "desc" },
    }),
    db.salaryPayment.findMany({
      where: { employeeId },
      orderBy: { paidAt: "desc" },
      take: 10,
    }),
    db.shiftInstance.findMany({
      where: {
        stationId: ctx.stationId,
        businessDate,
      },
      select: { id: true, shiftNumber: true, shiftCode: true },
    }),
    db.caShiftSettlement.findMany({
      where: { caId: employeeId },
      orderBy: { updatedAt: "desc" },
      take: 10,
      include: {
        shiftInstance: {
          select: { businessDate: true, shiftNumber: true, shiftCode: true },
        },
      },
    }),
    db.payrollAdjustment.findMany({
      where: { employeeId, type: "DEDUCTION" },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  // Attendance counts
  let daysPresent = 0;
  let daysLeave = 0;
  for (const rec of attendanceRecords) {
    if (rec.status === "PRESENT") daysPresent += 1;
    else if (rec.status === "HALF_DAY") daysPresent += 0.5;
    else if (rec.status === "LEAVE") daysLeave += 1;
  }

  // Payroll calculations (30-day month)
  let incentivesAndBonus = 0;
  let advanceAndDeductions = 0;
  for (const adj of payrollAdjustments) {
    const amt = toNumber(adj.amount);
    if (adj.type === "INCENTIVE" || adj.type === "BONUS") {
      incentivesAndBonus += amt;
    } else if (adj.type === "ADVANCE" || adj.type === "DEDUCTION") {
      advanceAndDeductions += amt;
    }
  }

  const salarySummary = computeNetSalary({
    monthlyGross: toNumber(employee.monthlyGross),
    daysPresent,
    incentivesAndBonus,
    advanceAndDeductions,
  });

  // Today's shifts, pump assignments & settlement KPIs
  const todayShiftIds = todayShifts.map((s) => s.id);
  const shiftInfoById = new Map(todayShifts.map((s) => [s.id, s]));

  const [todayAssignments, todaySettlements, todayDeposits] =
    todayShiftIds.length > 0
      ? await Promise.all([
          db.pumpAssignment.findMany({
            where: {
              shiftInstanceId: { in: todayShiftIds },
              caId: employeeId,
              status: { not: "CANCELLED" },
            },
            include: {
              pump: { select: { unitLabel: true, number: true } },
              nozzle: { select: { displayCode: true, fuelType: true } },
              readings: {
                select: {
                  openingMeter: true,
                  closingMeter: true,
                  testingQty: true,
                  rate: true,
                },
              },
            },
            orderBy: { startAt: "asc" },
          }),
          db.caShiftSettlement.findMany({
            where: {
              shiftInstanceId: { in: todayShiftIds },
              caId: employeeId,
            },
          }),
          db.caDeposit.findMany({
            where: {
              shiftInstanceId: { in: todayShiftIds },
              caId: employeeId,
            },
          }),
        ])
      : [[], [], []];

  let salesTodayAmount = 0;
  let salesTodayLitres = 0;
  for (const a of todayAssignments) {
    for (const r of a.readings) {
      const { qty, amount } = computeReadingSales(r);
      salesTodayLitres += qty;
      salesTodayAmount += amount;
    }
  }

  let todayNonCash = 0;
  for (const s of todaySettlements) {
    todayNonCash +=
      toNumber(s.upiAmount) + toNumber(s.cardAmount) + toNumber(s.creditAmount);
  }

  let cashDeposited = 0;
  let awaitingApprovalAmount = 0;
  for (const d of todayDeposits) {
    const amt = toNumber(d.amount);
    if (d.status === "CONFIRMED") cashDeposited += amt;
    else if (d.status === "PENDING") awaitingApprovalAmount += amt;
  }

  const cashExpected = round2(Math.max(0, salesTodayAmount - todayNonCash));
  const balancePending = round2(cashExpected - cashDeposited);

  // Documents (always all 5 types)
  const documents = mapEmployeeDocuments(employee.documents);

  // Balance shortage (monthly + all-time from PayrollAdjustment DEDUCTION)
  const monthlyShortageTotal = round2(
    allDeductions
      .filter((d) => d.month === month)
      .reduce((acc, d) => acc + toNumber(d.amount), 0),
  );
  const allTimeShortageTotal = round2(
    allDeductions.reduce((acc, d) => acc + toNumber(d.amount), 0),
  );

  // Last 10 shift variances (closingCarryBal: + excess / - shortage convention or raw)
  const last10ShiftVariances = recentSettlements.map((s) => ({
    shiftInstanceId: s.shiftInstanceId,
    businessDate: formatDateOnly(s.shiftInstance.businessDate),
    shiftNumber: s.shiftInstance.shiftNumber,
    shiftCode: s.shiftInstance.shiftCode,
    variance: round2(toNumber(s.closingCarryBal)),
  }));
  const totalVariance = round2(
    last10ShiftVariances.reduce((acc, v) => acc + v.variance, 0),
  );

  return {
    businessDate: businessDateStr,
    month,
    profile: {
      id: employee.id,
      empCode: employee.empCode,
      name: employee.name,
      role: employee.role,
      designation: employee.designation,
      phone: employee.phone,
      address: employee.address,
      joinedAt: formatDateOnly(employee.joinedAt),
      status: employee.onLeave ? "ON_LEAVE" : employee.status,
      onLeave: employee.onLeave,
      daysPresent,
      daysLeave,
    },
    dailySettlement: {
      salesTodayAmount: round2(salesTodayAmount),
      salesTodayLitres: round2(salesTodayLitres),
      cashExpected,
      cashDeposited: round2(cashDeposited),
      awaitingApprovalAmount: round2(awaitingApprovalAmount),
      balancePending,
    },
    salaryAndAttendance: {
      ...salarySummary,
      daysPresent,
      daysLeave,
      recentSalaryPayments: salaryPayments.map((p) => ({
        id: p.id,
        month: p.month,
        amount: round2(toNumber(p.amount)),
        method: p.method,
        referenceNo: p.referenceNo,
        paidAt: p.paidAt.toISOString(),
      })),
    },
    documents,
    balanceShortage: {
      monthlyTotal: monthlyShortageTotal,
      allTimeTotal: allTimeShortageTotal,
      entries: allDeductions.map((d) => ({
        id: d.id,
        month: d.month,
        amount: round2(toNumber(d.amount)),
        note: d.note,
        createdAt: d.createdAt.toISOString(),
      })),
    },
    uniformItems: employee.uniformItems.map((u) => ({
      id: u.id,
      itemName: u.itemName,
      size: u.size,
      quantity: u.quantity,
      issuedAt: formatDateOnly(u.issuedAt),
      returnedAt: u.returnedAt ? formatDateOnly(u.returnedAt) : null,
      condition: u.condition,
      note: u.note,
      createdAt: u.createdAt.toISOString(),
    })),
    pumpAssignments: todayAssignments.map((a) => {
      const shift = shiftInfoById.get(a.shiftInstanceId);
      return {
        id: a.id,
        shiftNumber: shift?.shiftNumber ?? null,
        shiftCode: shift?.shiftCode ?? null,
        unitLabel: a.pump.unitLabel,
        side: a.side,
        nozzleDisplayCode: a.nozzle.displayCode,
        fuelType: a.nozzle.fuelType,
        status: a.status,
      };
    }),
    last10ShiftVariances: {
      items: last10ShiftVariances,
      totalVariance,
    },
  };
}

// ---------------------------------------------------------------------------
// 3. Update Employee Status (PATCH /api/employees/[id]/status)
// ---------------------------------------------------------------------------

export async function updateEmployeeStatus(
  ctx: AuthContext,
  employeeId: string,
  input: UpdateEmployeeStatusInput,
) {
  if (
    !hasPermission(ctx.role, "employees:attendance") &&
    !hasPermission(ctx.role, "employees:payroll")
  ) {
    throw new ForbiddenError(
      "Requires 'employees:attendance' or 'employees:payroll' permission.",
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.employee.findFirst({
      where: { id: employeeId, stationId: ctx.stationId },
    });

    if (!existing) {
      throw new NotFoundError("Employee not found.");
    }

    const nextOnLeave = input.onLeave ?? existing.onLeave;
    const nextStatus =
      input.status ?? (nextOnLeave ? "ON_LEAVE" : "ACTIVE");

    const updated = await tx.employee.update({
      where: { id: existing.id },
      data: {
        onLeave: nextOnLeave,
        status: nextStatus,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Employee",
        entityId: existing.id,
        action: "STATUS_UPDATED",
        beforeState: {
          status: existing.status,
          onLeave: existing.onLeave,
        },
        afterState: {
          status: updated.status,
          onLeave: updated.onLeave,
        },
        reason: input.note ?? null,
      },
    });

    return {
      id: updated.id,
      empCode: updated.empCode,
      name: updated.name,
      status: updated.status,
      onLeave: updated.onLeave,
      updatedAt: updated.updatedAt.toISOString(),
    };
  });
}

// ---------------------------------------------------------------------------
// 4. Record Salary Payment (POST /api/employees/[id]/salary-payments)
// ---------------------------------------------------------------------------

export async function recordSalaryPayment(
  ctx: AuthContext,
  employeeId: string,
  input: CreateSalaryPaymentInput,
) {
  assertPermission(ctx, "employees:payroll");
  const db = getDb();

  return db.$transaction(async (tx) => {
    const employee = await tx.employee.findFirst({
      where: { id: employeeId, stationId: ctx.stationId },
    });

    if (!employee) {
      throw new NotFoundError("Employee not found.");
    }

    const paidAt = input.paidAt ? new Date(input.paidAt) : new Date();

    const payment = await tx.salaryPayment.create({
      data: {
        employeeId: employee.id,
        month: input.month,
        amount: new Prisma.Decimal(input.amount),
        method: input.method,
        referenceNo: input.referenceNo ?? null,
        paidAt,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "SalaryPayment",
        entityId: payment.id,
        action: "CREATED",
        afterState: {
          employeeId: employee.id,
          month: payment.month,
          amount: toNumber(payment.amount),
          method: payment.method,
          referenceNo: payment.referenceNo,
          paidAt: payment.paidAt.toISOString(),
        },
      },
    });

    return {
      id: payment.id,
      employeeId: payment.employeeId,
      month: payment.month,
      amount: round2(toNumber(payment.amount)),
      method: payment.method,
      referenceNo: payment.referenceNo,
      paidAt: payment.paidAt.toISOString(),
      createdAt: payment.createdAt.toISOString(),
    };
  });
}

// ---------------------------------------------------------------------------
// 5. Upload & Verify Employee Documents
// ---------------------------------------------------------------------------

export async function uploadEmployeeDocument(
  ctx: AuthContext,
  employeeId: string,
  input: UploadEmployeeDocumentInput,
) {
  if (!hasAnyRole(ctx.role, ["OWNER", "MANAGER"])) {
    throw new ForbiddenError(
      "Only OWNER or MANAGER can upload employee documents.",
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const employee = await tx.employee.findFirst({
      where: { id: employeeId, stationId: ctx.stationId },
    });

    if (!employee) {
      throw new NotFoundError("Employee not found.");
    }

    const now = new Date();
    const doc = await tx.employeeDocument.upsert({
      where: {
        employeeId_docType: {
          employeeId: employee.id,
          docType: input.docType,
        },
      },
      create: {
        employeeId: employee.id,
        docType: input.docType,
        status: "PENDING",
        fileName: input.fileName,
        fileType: input.fileType ?? null,
        fileSize: input.fileSize ?? null,
        fileUrl: input.fileUrl,
        verified: false,
        uploadedAt: now,
      },
      update: {
        status: "PENDING",
        fileName: input.fileName,
        fileType: input.fileType ?? null,
        fileSize: input.fileSize ?? null,
        fileUrl: input.fileUrl,
        verified: false,
        uploadedAt: now,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "EmployeeDocument",
        entityId: doc.id,
        action: "UPLOADED",
        afterState: {
          employeeId: employee.id,
          docType: doc.docType,
          fileName: doc.fileName,
          fileUrl: doc.fileUrl,
          status: doc.status,
          verified: doc.verified,
        },
      },
    });

    return {
      id: doc.id,
      employeeId: doc.employeeId,
      docType: doc.docType,
      status: doc.status,
      fileName: doc.fileName,
      fileType: doc.fileType,
      fileSize: doc.fileSize,
      fileUrl: doc.fileUrl,
      verified: doc.verified,
      uploadedAt: doc.uploadedAt ? doc.uploadedAt.toISOString() : null,
    };
  });
}

export async function verifyEmployeeDocument(
  ctx: AuthContext,
  employeeId: string,
  docId: string,
  input: VerifyEmployeeDocumentInput,
) {
  if (!hasAnyRole(ctx.role, ["OWNER", "MANAGER"])) {
    throw new ForbiddenError(
      "Only OWNER or MANAGER can verify employee documents.",
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.employeeDocument.findFirst({
      where: {
        id: docId,
        employeeId,
        employee: { stationId: ctx.stationId },
      },
    });

    if (!existing) {
      throw new NotFoundError("Employee document not found.");
    }

    const updated = await tx.employeeDocument.update({
      where: { id: existing.id },
      data: {
        verified: input.verified,
        status: input.verified ? "VERIFIED" : "PENDING",
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "EmployeeDocument",
        entityId: updated.id,
        action: input.verified ? "VERIFIED" : "UNVERIFIED",
        beforeState: {
          status: existing.status,
          verified: existing.verified,
        },
        afterState: {
          status: updated.status,
          verified: updated.verified,
        },
      },
    });

    return {
      id: updated.id,
      employeeId: updated.employeeId,
      docType: updated.docType,
      status: updated.status,
      verified: updated.verified,
      fileUrl: updated.fileUrl,
      uploadedAt: updated.uploadedAt ? updated.uploadedAt.toISOString() : null,
    };
  });
}

// ---------------------------------------------------------------------------
// 6. Issue & Update Employee Uniform Items
// ---------------------------------------------------------------------------

export async function issueEmployeeUniform(
  ctx: AuthContext,
  employeeId: string,
  input: CreateEmployeeUniformInput,
) {
  if (!hasAnyRole(ctx.role, ["OWNER", "MANAGER"])) {
    throw new ForbiddenError(
      "Only OWNER or MANAGER can issue uniform items.",
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const employee = await tx.employee.findFirst({
      where: { id: employeeId, stationId: ctx.stationId },
    });

    if (!employee) {
      throw new NotFoundError("Employee not found.");
    }

    const uniform = await tx.employeeUniform.create({
      data: {
        employeeId: employee.id,
        itemName: input.itemName,
        size: input.size ?? null,
        quantity: input.quantity,
        issuedAt: parseDateOnly(input.issuedAt),
        condition: input.condition ?? null,
        note: input.note ?? null,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "EmployeeUniform",
        entityId: uniform.id,
        action: "ISSUED",
        afterState: {
          employeeId: employee.id,
          itemName: uniform.itemName,
          size: uniform.size,
          quantity: uniform.quantity,
          issuedAt: formatDateOnly(uniform.issuedAt),
          condition: uniform.condition,
          note: uniform.note,
        },
      },
    });

    return {
      id: uniform.id,
      employeeId: uniform.employeeId,
      itemName: uniform.itemName,
      size: uniform.size,
      quantity: uniform.quantity,
      issuedAt: formatDateOnly(uniform.issuedAt),
      returnedAt: uniform.returnedAt ? formatDateOnly(uniform.returnedAt) : null,
      condition: uniform.condition,
      note: uniform.note,
      createdAt: uniform.createdAt.toISOString(),
    };
  });
}

export async function updateEmployeeUniform(
  ctx: AuthContext,
  employeeId: string,
  uniformId: string,
  input: UpdateEmployeeUniformInput,
) {
  if (!hasAnyRole(ctx.role, ["OWNER", "MANAGER"])) {
    throw new ForbiddenError(
      "Only OWNER or MANAGER can update uniform items.",
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const existing = await tx.employeeUniform.findFirst({
      where: {
        id: uniformId,
        employeeId,
        employee: { stationId: ctx.stationId },
      },
    });

    if (!existing) {
      throw new NotFoundError("Uniform item not found.");
    }

    const updated = await tx.employeeUniform.update({
      where: { id: existing.id },
      data: {
        ...(input.size !== undefined ? { size: input.size } : {}),
        ...(input.quantity !== undefined ? { quantity: input.quantity } : {}),
        ...(input.returnedAt !== undefined
          ? {
              returnedAt: input.returnedAt
                ? parseDateOnly(input.returnedAt)
                : null,
            }
          : {}),
        ...(input.condition !== undefined ? { condition: input.condition } : {}),
        ...(input.note !== undefined ? { note: input.note } : {}),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "EmployeeUniform",
        entityId: updated.id,
        action: "UPDATED",
        beforeState: {
          size: existing.size,
          quantity: existing.quantity,
          returnedAt: existing.returnedAt
            ? formatDateOnly(existing.returnedAt)
            : null,
          condition: existing.condition,
          note: existing.note,
        },
        afterState: {
          size: updated.size,
          quantity: updated.quantity,
          returnedAt: updated.returnedAt
            ? formatDateOnly(updated.returnedAt)
            : null,
          condition: updated.condition,
          note: updated.note,
        },
      },
    });

    return {
      id: updated.id,
      employeeId: updated.employeeId,
      itemName: updated.itemName,
      size: updated.size,
      quantity: updated.quantity,
      issuedAt: formatDateOnly(updated.issuedAt),
      returnedAt: updated.returnedAt ? formatDateOnly(updated.returnedAt) : null,
      condition: updated.condition,
      note: updated.note,
      createdAt: updated.createdAt.toISOString(),
    };
  });
}

// ---------------------------------------------------------------------------
// 7. Employees Overview (GET /api/employees/overview)
// ---------------------------------------------------------------------------

function getCurrentMonth(): string {
  return getCurrentDateOnly().slice(0, 7);
}

export async function getEmployeesOverview(
  ctx: AuthContext,
  query: EmployeesOverviewQueryInput,
) {
  assertPermission(ctx, "employees:read");
  const db = getDb();

  const month = query.month ?? getCurrentMonth();
  const { start: monthStart, end: monthEnd } = computeMonthDateRange(month);

  const where: Prisma.EmployeeWhereInput = {
    stationId: ctx.stationId,
  };

  if (query.role !== "ALL") {
    where.role = query.role;
  }

  if (query.search) {
    where.OR = [
      { name: { contains: query.search } },
      { empCode: { contains: query.search } },
      { phone: { contains: query.search } },
    ];
  }

  const employees = await db.employee.findMany({
    where,
    orderBy: [{ role: "asc" }, { empCode: "asc" }],
    include: {
      documents: {
        select: { status: true, verified: true },
      },
      attendanceRecords: {
        where: { date: { gte: monthStart, lte: monthEnd } },
        select: { status: true },
      },
      payrollAdjustments: {
        where: { month },
        select: { type: true, amount: true },
      },
      uniformItems: {
        where: { issuedAt: { gte: monthStart, lte: monthEnd } },
        select: { quantity: true },
      },
    },
  });

  let activeToday = 0;
  let balanceShortageTotal = 0;
  let netPayrollPayable = 0;

  const rows = employees.map((emp) => {
    const effectiveStatus = emp.onLeave ? "ON_LEAVE" : emp.status;
    if (effectiveStatus === "ACTIVE") {
      activeToday += 1;
    }

    let presentDays = 0;
    for (const rec of emp.attendanceRecords) {
      if (rec.status === "PRESENT") presentDays += 1;
      else if (rec.status === "HALF_DAY") presentDays += 0.5;
    }

    const docsVerified = emp.documents.filter(
      (d) => d.verified || d.status === "VERIFIED",
    ).length;

    let incentivesAndBonus = 0;
    let advanceAndDeductions = 0;
    let shortageTotal = 0;
    for (const adj of emp.payrollAdjustments) {
      const amt = toNumber(adj.amount);
      if (adj.type === "INCENTIVE" || adj.type === "BONUS") {
        incentivesAndBonus += amt;
      } else if (adj.type === "ADVANCE") {
        advanceAndDeductions += amt;
      } else if (adj.type === "DEDUCTION") {
        advanceAndDeductions += amt;
        shortageTotal += amt;
      }
    }

    const uniformTotal = emp.uniformItems.reduce(
      (sum, u) => sum + u.quantity,
      0,
    );

    const monthlyGross = toNumber(emp.monthlyGross);
    const salary = computeNetSalary({
      monthlyGross,
      daysPresent: presentDays,
      incentivesAndBonus,
      advanceAndDeductions,
    });

    balanceShortageTotal += shortageTotal;
    netPayrollPayable += salary.netSalaryPayable;

    return {
      id: emp.id,
      empCode: emp.empCode,
      name: emp.name,
      role: emp.role,
      designation: emp.designation,
      phone: emp.phone,
      status: effectiveStatus,
      onLeave: emp.onLeave,
      attendance: `${presentDays}/30`,
      presentDays,
      docsVerified: `${docsVerified}/${REQUIRED_DOCUMENT_TYPES.length}`,
      docsVerifiedCount: docsVerified,
      shortageTotal: round2(shortageTotal),
      uniformTotal,
      monthlyGross: round2(monthlyGross),
      netPayable: salary.netSalaryPayable,
    };
  });

  return {
    month,
    filters: {
      role: query.role,
      search: query.search ?? "",
    },
    summary: {
      totalStaff: rows.length,
      activeToday,
      balanceShortageTotal: round2(balanceShortageTotal),
      netPayrollPayable: round2(netPayrollPayable),
    },
    rows,
  };
}

// ---------------------------------------------------------------------------
// 8. Create Employee (POST /api/employees)
// ---------------------------------------------------------------------------

export async function createEmployee(
  ctx: AuthContext,
  input: CreateEmployeeInput,
) {
  if (
    !hasPermission(ctx.role, "employees:attendance") &&
    !hasPermission(ctx.role, "employees:payroll")
  ) {
    throw new ForbiddenError(
      "Requires 'employees:attendance' or 'employees:payroll' permission.",
    );
  }

  const db = getDb();

  return db.$transaction(async (tx) => {
    const existingCount = await tx.employee.count({
      where: { stationId: ctx.stationId, role: input.role },
    });
    const nextNum = 101 + existingCount;
    let empCode = `RSS-${input.role}-${nextNum}`;

    // Guard against gaps/collisions if an employee was deleted or seeded differently
    let suffix = nextNum;
    while (
      await tx.employee.findUnique({
        where: { stationId_empCode: { stationId: ctx.stationId, empCode } },
        select: { id: true },
      })
    ) {
      suffix += 1;
      empCode = `RSS-${input.role}-${suffix}`;
    }

    const joinedAt = input.joinedAt
      ? parseDateOnly(input.joinedAt)
      : parseDateOnly(getCurrentDateOnly());

    const created = await tx.employee.create({
      data: {
        stationId: ctx.stationId,
        empCode,
        name: input.name,
        role: input.role,
        designation: input.designation,
        phone: input.phone ?? null,
        address: input.address ?? null,
        joinedAt,
        status: "ACTIVE",
        monthlyGross: new Prisma.Decimal(input.monthlyGross),
        onLeave: false,
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "Employee",
        entityId: created.id,
        action: "CREATED",
        afterState: {
          empCode: created.empCode,
          name: created.name,
          role: created.role,
          designation: created.designation,
          phone: created.phone,
          monthlyGross: toNumber(created.monthlyGross),
          joinedAt: formatDateOnly(created.joinedAt),
          reference: input.reference ?? null,
          documentsPdfUrl: input.documentsPdfUrl ?? null,
        },
        reason: input.reference ?? null,
      },
    });

    return {
      id: created.id,
      empCode: created.empCode,
      name: created.name,
      role: created.role,
      designation: created.designation,
      phone: created.phone,
      address: created.address,
      joinedAt: formatDateOnly(created.joinedAt),
      status: created.status,
      onLeave: created.onLeave,
      monthlyGross: round2(toNumber(created.monthlyGross)),
      createdAt: created.createdAt.toISOString(),
    };
  });
}

// ---------------------------------------------------------------------------
// 9. Balance Shortage Register (GET / POST / CSV Export)
// ---------------------------------------------------------------------------

function extractDateDay(note: string | null, fallbackDate: Date): number {
  if (note) {
    const match = note.match(/(\d{4}-\d{2}-\d{2})/);
    if (match && match[1]) {
      const day = Number(match[1].slice(8, 10));
      if (day >= 1 && day <= 31) return day;
    }
  }
  return fallbackDate.getUTCDate();
}

export async function getShortageRegister(
  ctx: AuthContext,
  query: ShortagesQueryInput,
) {
  assertPermission(ctx, "employees:read");
  const db = getDb();

  const month = query.month ?? getCurrentMonth();
  const { end: monthEnd } = computeMonthDateRange(month);
  const daysInMonth = monthEnd.getUTCDate();

  const where: Prisma.EmployeeWhereInput = {
    stationId: ctx.stationId,
  };
  if (query.role !== "ALL") {
    where.role = query.role;
  }
  if (query.search) {
    where.OR = [
      { name: { contains: query.search } },
      { empCode: { contains: query.search } },
      { phone: { contains: query.search } },
    ];
  }

  const employees = await db.employee.findMany({
    where,
    orderBy: [{ empCode: "asc" }],
    select: {
      id: true,
      empCode: true,
      name: true,
      role: true,
      payrollAdjustments: {
        where: { month, type: "DEDUCTION" },
        select: { id: true, amount: true, note: true, createdAt: true },
        orderBy: { createdAt: "asc" },
      },
    },
  });

  const dayTotals: Record<string, number> = {};
  for (let d = 1; d <= 31; d += 1) {
    dayTotals[String(d)] = 0;
  }

  let monthShortage = 0;
  let staffWithShortageCount = 0;
  let entriesCount = 0;
  let highest: { employeeId: string; name: string; amount: number } | null =
    null;

  const rows = employees.map((emp) => {
    const dailyTotals: Record<string, number> = {};
    for (let d = 1; d <= 31; d += 1) {
      dailyTotals[String(d)] = 0;
    }

    let empTotal = 0;
    for (const adj of emp.payrollAdjustments) {
      const amt = toNumber(adj.amount);
      const day = extractDateDay(adj.note, adj.createdAt);
      const key = String(day);
      dailyTotals[key] = round2((dailyTotals[key] ?? 0) + amt);
      dayTotals[key] = round2((dayTotals[key] ?? 0) + amt);
      empTotal += amt;
      entriesCount += 1;
    }

    const total = round2(empTotal);
    monthShortage += total;
    if (total > 0) {
      staffWithShortageCount += 1;
    }
    if (!highest || total > highest.amount) {
      highest = {
        employeeId: emp.id,
        name: emp.name,
        amount: total,
      };
    }

    return {
      employeeId: emp.id,
      empCode: emp.empCode,
      name: emp.name,
      role: emp.role,
      dailyTotals,
      total,
    };
  });

  return {
    month,
    daysInMonth,
    filters: {
      role: query.role,
      search: query.search ?? "",
    },
    kpis: {
      monthShortage: round2(monthShortage),
      staffWithShortageCount,
      listedStaffCount: rows.length,
      entriesCount,
      highest,
    },
    rows,
    dayTotals,
  };
}

export async function addBalanceShortage(
  ctx: AuthContext,
  input: CreateBalanceShortageInput,
) {
  if (
    !hasPermission(ctx.role, "employees:attendance") &&
    !hasPermission(ctx.role, "employees:payroll")
  ) {
    throw new ForbiddenError(
      "Requires 'employees:attendance' or 'employees:payroll' permission.",
    );
  }

  const db = getDb();
  const month = input.date.slice(0, 7);
  const formattedNote = input.note
    ? `[${input.date}] ${input.note}`
    : `[${input.date}] Balance shortage entry`;

  return db.$transaction(async (tx) => {
    const employee = await tx.employee.findFirst({
      where: { id: input.employeeId, stationId: ctx.stationId },
      select: { id: true, name: true, empCode: true },
    });

    if (!employee) {
      throw new NotFoundError("Employee not found.");
    }

    const adjustment = await tx.payrollAdjustment.create({
      data: {
        employeeId: employee.id,
        month,
        type: "DEDUCTION",
        amount: new Prisma.Decimal(input.amount),
        note: formattedNote.slice(0, 255),
      },
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        entityType: "PayrollAdjustment",
        entityId: adjustment.id,
        action: "SHORTAGE_RECORDED",
        afterState: {
          employeeId: employee.id,
          month,
          date: input.date,
          type: adjustment.type,
          amount: toNumber(adjustment.amount),
          note: adjustment.note,
        },
      },
    });

    return {
      id: adjustment.id,
      employeeId: adjustment.employeeId,
      month: adjustment.month,
      date: input.date,
      type: adjustment.type,
      amount: round2(toNumber(adjustment.amount)),
      note: adjustment.note,
      createdAt: adjustment.createdAt.toISOString(),
    };
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function exportShortageRegisterCsv(
  ctx: AuthContext,
  query: ShortagesQueryInput,
): Promise<{ filename: string; csv: string }> {
  const data = await getShortageRegister(ctx, query);
  const days = Array.from({ length: data.daysInMonth }, (_, i) => String(i + 1));

  const header = ["Emp Code", "Name", "Role", ...days, "Total"].map(
    escapeCsvCell,
  );
  const lines = [header.join(",")];

  for (const row of data.rows) {
    const line = [
      row.empCode,
      row.name,
      row.role,
      ...days.map((d) => row.dailyTotals[d] ?? 0),
      row.total,
    ].map(escapeCsvCell);
    lines.push(line.join(","));
  }

  const footer = [
    "TOTAL",
    "",
    "",
    ...days.map((d) => data.dayTotals[d] ?? 0),
    data.kpis.monthShortage,
  ].map(escapeCsvCell);
  lines.push(footer.join(","));

  return {
    filename: `balance-shortage-${data.month}.csv`,
    csv: lines.join("\n"),
  };
}

