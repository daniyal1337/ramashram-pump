import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { confirmMeterReading } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ readingId: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { readingId } = await context.params;
    const data = await confirmMeterReading(ctx, readingId);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

