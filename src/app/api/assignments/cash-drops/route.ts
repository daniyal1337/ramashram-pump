import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { cashDropsQuerySchema } from "@/server/modules/assignments/assignments.schema";
import { listCashDrops } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("assignments:read");
    const sp = req.nextUrl.searchParams;
    const query = cashDropsQuerySchema.parse({
      caId: sp.get("caId") ?? undefined,
      shiftNumber: sp.get("shiftNumber") ?? undefined,
      businessDate: sp.get("businessDate") ?? undefined,
      search: sp.get("search") ?? undefined,
    });
    const data = await listCashDrops(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

