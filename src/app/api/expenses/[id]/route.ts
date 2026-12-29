import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import {
  expenseIdParamSchema,
  updateExpenseSchema,
} from "@/server/modules/expenses/expenses.schema";
import {
  deleteExpense,
  updateExpense,
} from "@/server/modules/expenses/expenses.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("expenses:write");
    const params = await context.params;
    const { id } = expenseIdParamSchema.parse(params);
    const body = await req.json();
    const input = updateExpenseSchema.parse(body);
    const data = await updateExpense(ctx, id, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("expenses:write");
    const params = await context.params;
    const { id } = expenseIdParamSchema.parse(params);
    const data = await deleteExpense(ctx, id);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

