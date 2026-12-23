import type { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createFuelPriceSchema } from "@/server/modules/stock/stock.schema";
import {
  createFuelPrice,
  listFuelPrices,
} from "@/server/modules/stock/stock.service";
import { handleApiError, jsonCreated, jsonOk } from "@/server/utils/http";

export async function GET() {
  try {
    const ctx = await requirePermission("stock:read");
    const prices = await listFuelPrices(ctx);
    return jsonOk(prices);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("settings:write");
    const body = createFuelPriceSchema.parse(await req.json());
    const price = await createFuelPrice(ctx, body);
    return jsonCreated(price);
  } catch (err) {
    return handleApiError(err);
  }
}

