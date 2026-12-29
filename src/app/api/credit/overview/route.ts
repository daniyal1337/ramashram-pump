import { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { creditOverviewQuerySchema } from "@/server/modules/credit/credit.schema";
import { getCreditOverview } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("credit:read");
    const params = req.nextUrl.searchParams;
    const query = creditOverviewQuerySchema.parse({
      businessDate: params.get("businessDate") ?? undefined,
      search: params.get("search") ?? undefined,
      status: params.get("status") ?? undefined,
    });
    const data = await getCreditOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

