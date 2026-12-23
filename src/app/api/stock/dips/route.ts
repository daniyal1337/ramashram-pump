import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createTankDipSchema } from "@/server/modules/stock/stock.schema";
import { recordTankDip } from "@/server/modules/stock/stock.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("stock:dips");
    const body = createTankDipSchema.parse(await req.json());
    const dip = await recordTankDip(ctx, body);
    return jsonCreated(dip);
  } catch (err) {
    return handleApiError(err);
  }
}

