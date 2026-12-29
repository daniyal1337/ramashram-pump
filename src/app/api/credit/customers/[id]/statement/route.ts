import { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { statementQuerySchema } from "@/server/modules/credit/credit.schema";
import { getCustomerStatement } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("credit:read");
    const { id } = await context.params;
    const params = req.nextUrl.searchParams;
    const query = statementQuerySchema.parse({
      period: params.get("period") ?? undefined,
      from: params.get("from") ?? undefined,
      to: params.get("to") ?? undefined,
    });
    const data = await getCustomerStatement(ctx, id, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

