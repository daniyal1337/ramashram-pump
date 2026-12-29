import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  caProfileQuerySchema,
  employeeIdParamSchema,
} from "@/server/modules/employees/employees.schema";
import { getCaProfileDetail } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { id } = employeeIdParamSchema.parse(await context.params);
    const params = req.nextUrl.searchParams;
    const query = caProfileQuerySchema.parse({
      businessDate: params.get("businessDate") ?? undefined,
      month: params.get("month") ?? undefined,
    });
    const data = await getCaProfileDetail(ctx, id, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

