import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { expensesOverviewQuerySchema } from "@/server/modules/expenses/expenses.schema";
import { getExpensesOverview } from "@/server/modules/expenses/expenses.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("expenses:read");
    const params = req.nextUrl.searchParams;
    const query = expensesOverviewQuerySchema.parse({
      businessDate: params.get("businessDate") ?? undefined,
      search: params.get("search") ?? undefined,
      category: params.get("category") ?? undefined,
      method: params.get("method") ?? undefined,
    });
    const data = await getExpensesOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

