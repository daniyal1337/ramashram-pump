import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { shortagesQuerySchema } from "@/server/modules/employees/employees.schema";
import { exportShortageRegisterCsv } from "@/server/modules/employees/employees.service";
import { handleApiError } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("employees:read");
    const sp = req.nextUrl.searchParams;
    const query = shortagesQuerySchema.parse({
      month: sp.get("month") ?? undefined,
      role: sp.get("role") ?? undefined,
      search: sp.get("search") ?? undefined,
    });
    const { filename, csv } = await exportShortageRegisterCsv(ctx, query);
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

