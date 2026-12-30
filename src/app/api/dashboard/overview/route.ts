import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { dashboardOverviewQuerySchema } from "@/server/modules/dashboard/dashboard.schema";
import { getDashboardOverview } from "@/server/modules/dashboard/dashboard.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuth(req);
    const params = req.nextUrl.searchParams;
    const query = dashboardOverviewQuerySchema.parse({
      shiftNumber: params.get("shiftNumber") ?? undefined,
      businessDate: params.get("businessDate") ?? undefined,
      range: params.get("range") ?? undefined,
      series: params.get("series") ?? undefined,
      from: params.get("from") ?? undefined,
      to: params.get("to") ?? undefined,
    });
    const data = await getDashboardOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

