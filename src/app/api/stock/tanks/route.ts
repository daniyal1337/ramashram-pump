import { requirePermission } from "@/server/modules/auth/session";
import { listTanks } from "@/server/modules/stock/stock.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET() {
  try {
    const ctx = await requirePermission("stock:read");
    const tanks = await listTanks(ctx);
    return jsonOk(tanks);
  } catch (err) {
    return handleApiError(err);
  }
}

