import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import {
  dailySheetDateQuerySchema,
  upsertDailySheetSchema,
} from "@/server/modules/daily-sheet/daily-sheet.schema";
import {
  getDailySheet,
  saveDailySheet,
} from "@/server/modules/daily-sheet/daily-sheet.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("daily_sheet:read");
    const dateParam = req.nextUrl.searchParams.get("date") ?? undefined;
    const query = dailySheetDateQuerySchema.parse({ date: dateParam });
    const data = await getDailySheet(ctx, query.date);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const ctx = await requirePermission("daily_sheet:write");
    const body = await req.json();
    const input = upsertDailySheetSchema.parse(body);
    const data = await saveDailySheet(ctx, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

