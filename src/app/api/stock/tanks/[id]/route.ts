import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { updateTankAlertSchema } from "@/server/modules/stock/stock.schema";
import {
  getTankById,
  updateTankAlertThreshold,
} from "@/server/modules/stock/stock.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requirePermission("stock:read");
    const { id } = await context.params;
    const tank = await getTankById(ctx, id);
    return jsonOk(tank);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest, context: RouteContext) {
  try {
    const ctx = await requirePermission("stock:deliveries");
    const { id } = await context.params;
    const body = updateTankAlertSchema.parse(await req.json());
    const updated = await updateTankAlertThreshold(ctx, id, body);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

