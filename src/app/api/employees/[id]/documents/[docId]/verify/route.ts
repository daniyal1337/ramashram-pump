import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  employeeDocParamSchema,
  verifyEmployeeDocumentSchema,
} from "@/server/modules/employees/employees.schema";
import { verifyEmployeeDocument } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string; docId: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { id, docId } = employeeDocParamSchema.parse(await context.params);
    const body = await req.json();
    const input = verifyEmployeeDocumentSchema.parse(body);
    const data = await verifyEmployeeDocument(ctx, id, docId, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

