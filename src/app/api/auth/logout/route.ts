import { revokeCurrentSession } from "@/server/modules/auth/session";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(req: Request) {
  try {
    await revokeCurrentSession(req);
    return jsonOk({ signedOut: true });
  } catch (err) {
    return handleApiError(err);
  }
}

