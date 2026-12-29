import { requirePermission } from "@/server/modules/auth/session";
import { rejectDepositSchema } from "@/server/modules/cash/cash.schema";
import { rejectCaDeposit } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("cash:deposit_confirm");
    const { id } = await context.params;
    const body: unknown = await req.json();
    const input = rejectDepositSchema.parse(body);
    const data = await rejectCaDeposit(ctx, id, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

