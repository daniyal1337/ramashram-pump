import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { meterCorrectionSchema } from "@/server/modules/sales/sales.schema";
import { correctMeterReading } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ readingId: string }> },
) {
  try {
    const ctx = await requirePermission("sales:meter_override");
    const { readingId } = await context.params;
    const body: unknown = await req.json();
    const input = meterCorrectionSchema.parse(body);
    const data = await correctMeterReading(ctx, readingId, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

