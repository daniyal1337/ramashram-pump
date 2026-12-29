import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { salesOverviewQuerySchema } from "@/server/modules/sales/sales.schema";
import { getSalesOverview } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("sales:read");
    const sp = req.nextUrl.searchParams;
    const query = salesOverviewQuerySchema.parse({
      shiftNumber: sp.get("shiftNumber") ?? undefined,
      businessDate: sp.get("businessDate") ?? undefined,
    });
    const data = await getSalesOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

