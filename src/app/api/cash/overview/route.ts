import { requireAuth } from "@/server/modules/auth/session";
import { cashOverviewQuerySchema } from "@/server/modules/cash/cash.schema";
import { getCashOverview } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth();
    const { searchParams } = new URL(req.url);
    const input = cashOverviewQuerySchema.parse({
      businessDate: searchParams.get("businessDate"),
    });
    const data = await getCashOverview(ctx, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

