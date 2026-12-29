import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createExpenseSchema } from "@/server/modules/expenses/expenses.schema";
import { createExpense } from "@/server/modules/expenses/expenses.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("expenses:write");
    const body = await req.json();
    const input = createExpenseSchema.parse(body);
    const data = await createExpense(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

