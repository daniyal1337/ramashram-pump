import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { updateCaSettlementSchema } from "@/server/modules/sales/sales.schema";
import { updateCaSettlement } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ caId: string }> },
) {
  try {
    const ctx = await requirePermission("sales:settlement_edit");
    const { caId } = await context.params;
    const body: unknown = await req.json();
    const input = updateCaSettlementSchema.parse(body);
    const data = await updateCaSettlement(ctx, caId, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

