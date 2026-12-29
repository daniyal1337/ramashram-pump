import { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createCreditPaymentSchema } from "@/server/modules/credit/credit.schema";
import { recordCreditPayment } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("credit:payment");
    const body: unknown = await req.json();
    const input = createCreditPaymentSchema.parse(body);
    const data = await recordCreditPayment(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

