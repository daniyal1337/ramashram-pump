import { NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { createCreditCustomerSchema } from "@/server/modules/credit/credit.schema";
import { createCreditCustomer } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuth();
    const body: unknown = await req.json();
    const input = createCreditCustomerSchema.parse(body);
    const data = await createCreditCustomer(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

