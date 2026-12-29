import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  employeeIdParamSchema,
  updateEmployeeStatusSchema,
} from "@/server/modules/employees/employees.schema";
import { updateEmployeeStatus } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { id } = employeeIdParamSchema.parse(await context.params);
    const body = await req.json();
    const input = updateEmployeeStatusSchema.parse(body);
    const data = await updateEmployeeStatus(ctx, id, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

