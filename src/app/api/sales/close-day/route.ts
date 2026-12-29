import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { closeDaySchema } from "@/server/modules/sales/sales.schema";
import { closeDay } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("sales:close_day");
    const body: unknown = await req.json();
    const input = closeDaySchema.parse(body);
    const data = await closeDay(ctx, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

