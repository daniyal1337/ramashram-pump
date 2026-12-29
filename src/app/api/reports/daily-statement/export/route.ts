import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { dailyStatementQuerySchema } from "@/server/modules/reports/reports.schema";
import { exportDailyStatementCsv } from "@/server/modules/reports/reports.service";
import { handleApiError } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("reports:export");
    const dateParam = req.nextUrl.searchParams.get("date") ?? undefined;
    const query = dailyStatementQuerySchema.parse({ date: dateParam });
    const { filename, csv } = await exportDailyStatementCsv(ctx, query.date);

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

