import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { getCashDropReceipt } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("assignments:read");
    const { id } = await context.params;
    const data = await getCashDropReceipt(ctx, id);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

