import { type NextRequest, NextResponse } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { dailySheetDateQuerySchema } from "@/server/modules/daily-sheet/daily-sheet.schema";
import { exportDailySheetCsv } from "@/server/modules/daily-sheet/daily-sheet.service";
import { handleApiError } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("daily_sheet:read");
    const dateParam = req.nextUrl.searchParams.get("date") ?? undefined;
    const query = dailySheetDateQuerySchema.parse({ date: dateParam });
    const { filename, csv } = await exportDailySheetCsv(ctx, query.date);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

