import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { digitalPaymentIdParamSchema } from "@/server/modules/digital-payments/digital-payments.schema";
import { deleteDigitalPayment } from "@/server/modules/digital-payments/digital-payments.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("sales:settlement_edit");
    const params = await context.params;
    const { id } = digitalPaymentIdParamSchema.parse(params);
    const data = await deleteDigitalPayment(ctx, id);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

