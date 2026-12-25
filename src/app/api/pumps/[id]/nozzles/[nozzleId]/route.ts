import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { remapNozzleTankSchema } from "@/server/modules/pumps/pumps.schema";
import { remapNozzleTank } from "@/server/modules/pumps/pumps.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

interface RouteContext {
  params: Promise<{ id: string; nozzleId: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requirePermission("pumps:write");
    const { id, nozzleId } = await context.params;
    const body = remapNozzleTankSchema.parse(await req.json());
    const updated = await remapNozzleTank(ctx, id, nozzleId, body);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

