import { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { getCreditCustomerDetail } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("credit:read");
    const { id } = await context.params;
    const data = await getCreditCustomerDetail(ctx, id);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

