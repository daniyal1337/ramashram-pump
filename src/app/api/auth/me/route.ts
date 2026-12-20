import { requireAuth } from "@/server/modules/auth/session";
import { getCurrentUser } from "@/server/modules/auth/auth.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: Request) {
  try {
    const ctx = await requireAuth(req);
    const user = await getCurrentUser(ctx);
    return jsonOk({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

