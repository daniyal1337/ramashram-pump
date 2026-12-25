import { requirePermission } from "@/server/modules/auth/session";
import { getStockOverview } from "@/server/modules/stock/stock.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET() {
  try {
    const ctx = await requirePermission("stock:read");
    const overview = await getStockOverview(ctx);
    return jsonOk(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

