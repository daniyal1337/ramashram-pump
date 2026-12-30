import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { updateFuelPricesSchema } from "@/server/modules/settings/settings.schema";
import { updateFuelPrices } from "@/server/modules/settings/settings.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requirePermission("settings:write");
    const body = await req.json();
    const input = updateFuelPricesSchema.parse(body);
    const data = await updateFuelPrices(ctx, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

