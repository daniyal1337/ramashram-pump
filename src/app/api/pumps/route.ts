import { requirePermission } from "@/server/modules/auth/session";
import { listPumps } from "@/server/modules/pumps/pumps.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET() {
  try {
    const ctx = await requirePermission("pumps:read");
    const pumps = await listPumps(ctx);
    return jsonOk(pumps);
  } catch (err) {
    return handleApiError(err);
  }
}

