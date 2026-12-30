import { requirePermission } from "@/server/modules/auth/session";
import { getSettings } from "@/server/modules/settings/settings.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET() {
  try {
    const ctx = await requirePermission("settings:read");
    const data = await getSettings(ctx);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

