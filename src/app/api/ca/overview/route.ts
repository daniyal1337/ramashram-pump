import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { caOverviewQuerySchema } from "@/server/modules/employees/employees.schema";
import { getCaOverview } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("employees:read");
    const params = req.nextUrl.searchParams;
    const query = caOverviewQuerySchema.parse({
      shiftNumber: params.get("shiftNumber") ?? undefined,
      businessDate: params.get("businessDate") ?? undefined,
      search: params.get("search") ?? undefined,
    });
    const data = await getCaOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

