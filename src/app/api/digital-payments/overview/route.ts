import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { digitalPaymentsQuerySchema } from "@/server/modules/digital-payments/digital-payments.schema";
import { getDigitalPaymentsOverview } from "@/server/modules/digital-payments/digital-payments.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("sales:read");
    const sp = req.nextUrl.searchParams;
    const query = digitalPaymentsQuerySchema.parse({
      mode: sp.get("mode") ?? undefined,
      date: sp.get("date") ?? undefined,
      month: sp.get("month") ?? undefined,
      channel: sp.get("channel") ?? undefined,
    });
    const data = await getDigitalPaymentsOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

