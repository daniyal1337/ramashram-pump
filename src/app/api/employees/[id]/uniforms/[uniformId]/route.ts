import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  employeeUniformParamSchema,
  updateEmployeeUniformSchema,
} from "@/server/modules/employees/employees.schema";
import { updateEmployeeUniform } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; uniformId: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { id, uniformId } = employeeUniformParamSchema.parse(
      await context.params,
    );
    const body = await req.json();
    const input = updateEmployeeUniformSchema.parse(body);
    const data = await updateEmployeeUniform(ctx, id, uniformId, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

