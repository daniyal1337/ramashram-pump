import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { dashboardNotificationsQuerySchema } from "@/server/modules/dashboard/dashboard.schema";
import { getDashboardNotifications } from "@/server/modules/dashboard/dashboard.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuth(req);
    const params = req.nextUrl.searchParams;
    const query = dashboardNotificationsQuerySchema.parse({
      businessDate: params.get("businessDate") ?? undefined,
      limit: params.get("limit") ?? undefined,
    });
    const data = await getDashboardNotifications(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

