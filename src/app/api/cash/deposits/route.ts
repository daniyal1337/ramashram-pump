import { requireAuth } from "@/server/modules/auth/session";
import { createCaDepositSchema } from "@/server/modules/cash/cash.schema";
import { recordCaDeposit } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: Request) {
  try {
    const ctx = await requireAuth();
    const body: unknown = await req.json();
    const input = createCaDepositSchema.parse(body);
    const data = await recordCaDeposit(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

