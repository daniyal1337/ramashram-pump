import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  createEmployeeUniformSchema,
  employeeIdParamSchema,
} from "@/server/modules/employees/employees.schema";
import { issueEmployeeUniform } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { id } = employeeIdParamSchema.parse(await context.params);
    const body = await req.json();
    const input = createEmployeeUniformSchema.parse(body);
    const data = await issueEmployeeUniform(ctx, id, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

