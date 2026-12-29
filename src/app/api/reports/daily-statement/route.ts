import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { dailyStatementQuerySchema } from "@/server/modules/reports/reports.schema";
import { getDailyStatement } from "@/server/modules/reports/reports.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("reports:read");
    const dateParam = req.nextUrl.searchParams.get("date") ?? undefined;
    const query = dailyStatementQuerySchema.parse({ date: dateParam });
    const data = await getDailyStatement(ctx, query.date);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

