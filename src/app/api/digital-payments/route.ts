import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createDigitalPaymentSchema } from "@/server/modules/digital-payments/digital-payments.schema";
import { createDigitalPayment } from "@/server/modules/digital-payments/digital-payments.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("sales:settlement_edit");
    const body = await req.json();
    const input = createDigitalPaymentSchema.parse(body);
    const data = await createDigitalPayment(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

