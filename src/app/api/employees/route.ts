import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { createEmployeeSchema } from "@/server/modules/employees/employees.schema";
import { createEmployee } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuth();
    const body = await req.json();
    const input = createEmployeeSchema.parse(body);
    const data = await createEmployee(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

