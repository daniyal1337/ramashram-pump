import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import {
  createSalaryPaymentSchema,
  employeeIdParamSchema,
} from "@/server/modules/employees/employees.schema";
import { recordSalaryPayment } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("employees:payroll");
    const { id } = employeeIdParamSchema.parse(await context.params);
    const body = await req.json();
    const input = createSalaryPaymentSchema.parse(body);
    const data = await recordSalaryPayment(ctx, id, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

