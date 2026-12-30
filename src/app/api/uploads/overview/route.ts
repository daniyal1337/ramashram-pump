import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { getUploadsOverview } from "@/server/modules/uploads/uploads.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("uploads:read", req);
    const data = await getUploadsOverview(ctx);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

