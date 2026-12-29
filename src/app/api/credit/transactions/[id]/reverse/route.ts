import { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { reverseCreditTxSchema } from "@/server/modules/credit/credit.schema";
import { reverseCreditTransaction } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("credit:reverse");
    const { id } = await context.params;
    const body: unknown = await req.json();
    const input = reverseCreditTxSchema.parse(body);
    const data = await reverseCreditTransaction(ctx, id, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

