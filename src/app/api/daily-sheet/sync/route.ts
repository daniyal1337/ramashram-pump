import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { dailySheetSyncBodySchema } from "@/server/modules/daily-sheet/daily-sheet.schema";
import { syncDailySheet } from "@/server/modules/daily-sheet/daily-sheet.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("daily_sheet:read");
    const body = await req.json();
    const input = dailySheetSyncBodySchema.parse(body);
    const data = await syncDailySheet(ctx, input.date);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

