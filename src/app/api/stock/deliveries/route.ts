import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createFuelDeliverySchema } from "@/server/modules/stock/stock.schema";
import { createFuelDelivery } from "@/server/modules/stock/stock.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("stock:deliveries");
    const body = createFuelDeliverySchema.parse(await req.json());
    const delivery = await createFuelDelivery(ctx, body);
    return jsonCreated(delivery);
  } catch (err) {
    return handleApiError(err);
  }
}

