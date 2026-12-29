import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { saveClosingMeterSchema } from "@/server/modules/sales/sales.schema";
import { saveClosingMeter } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ nozzleId: string }> },
) {
  try {
    const ctx = await requireAuth();
    const { nozzleId } = await context.params;
    const body: unknown = await req.json();
    const input = saveClosingMeterSchema.parse(body);
    const data = await saveClosingMeter(ctx, nozzleId, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

