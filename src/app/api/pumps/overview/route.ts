import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { forecourtQuerySchema } from "@/server/modules/pumps/pumps.schema";
import { getForecourtOverview } from "@/server/modules/pumps/pumps.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("pumps:read");
    const url = new URL(req.url);
    const query = forecourtQuerySchema.parse({
      shiftNumber: url.searchParams.get("shiftNumber") ?? undefined,
      businessDate: url.searchParams.get("businessDate") ?? undefined,
    });
    const overview = await getForecourtOverview(ctx, query);
    return jsonOk(overview);
  } catch (err) {
    return handleApiError(err);
  }
}

