import { NextResponse, type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { digitalPaymentsQuerySchema } from "@/server/modules/digital-payments/digital-payments.schema";
import { exportDigitalPaymentsCsv } from "@/server/modules/digital-payments/digital-payments.service";
import { handleApiError } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("reports:export");
    const sp = req.nextUrl.searchParams;
    const query = digitalPaymentsQuerySchema.parse({
      mode: sp.get("mode") ?? undefined,
      date: sp.get("date") ?? undefined,
      month: sp.get("month") ?? undefined,
      channel: sp.get("channel") ?? undefined,
    });
    const { filename, csv } = await exportDigitalPaymentsCsv(ctx, query);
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

