import { requirePermission } from "@/server/modules/auth/session";
import { confirmCaDeposit } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("cash:deposit_confirm");
    const { id } = await context.params;
    const data = await confirmCaDeposit(ctx, id);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

