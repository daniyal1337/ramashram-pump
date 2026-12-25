import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { updatePumpStatusSchema } from "@/server/modules/pumps/pumps.schema";
import { updatePumpStatus } from "@/server/modules/pumps/pumps.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requirePermission("pumps:maintenance");
    const { id } = await context.params;
    const body = updatePumpStatusSchema.parse(await req.json());
    const updated = await updatePumpStatus(ctx, id, body);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

