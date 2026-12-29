import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { analyticsOverviewQuerySchema } from "@/server/modules/analytics/analytics.schema";
import { getAnalyticsOverview } from "@/server/modules/analytics/analytics.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("analytics:read");
    const params = req.nextUrl.searchParams;
    const query = analyticsOverviewQuerySchema.parse({
      range: params.get("range") ?? undefined,
      fuel: params.get("fuel") ?? undefined,
      endDate: params.get("endDate") ?? undefined,
    });
    const data = await getAnalyticsOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

