import { NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createCreditSaleSchema } from "@/server/modules/credit/credit.schema";
import { recordCreditSale } from "@/server/modules/credit/credit.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("credit:sale");
    const body: unknown = await req.json();
    const input = createCreditSaleSchema.parse(body);
    const data = await recordCreditSale(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

