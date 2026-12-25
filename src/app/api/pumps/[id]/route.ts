import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { forecourtQuerySchema } from "@/server/modules/pumps/pumps.schema";
import { getPumpDetail } from "@/server/modules/pumps/pumps.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requirePermission("pumps:read");
    const { id } = await context.params;
    const url = new URL(req.url);
    const query = forecourtQuerySchema.parse({
      shiftNumber: url.searchParams.get("shiftNumber") ?? undefined,
      businessDate: url.searchParams.get("businessDate") ?? undefined,
    });
    const detail = await getPumpDetail(ctx, id, query);
    return jsonOk(detail);
  } catch (err) {
    return handleApiError(err);
  }
}

