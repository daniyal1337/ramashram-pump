import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { updateShiftTimingsSchema } from "@/server/modules/settings/settings.schema";
import { updateShiftTimings } from "@/server/modules/settings/settings.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(req: NextRequest) {
  try {
    const ctx = await requirePermission("settings:write");
    const body = await req.json();
    const input = updateShiftTimingsSchema.parse(body);
    const data = await updateShiftTimings(ctx, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

