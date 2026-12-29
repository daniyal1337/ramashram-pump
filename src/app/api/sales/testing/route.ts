import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { addFuelTestingSchema } from "@/server/modules/sales/sales.schema";
import { addFuelTesting } from "@/server/modules/sales/sales.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("sales:testing");
    const body: unknown = await req.json();
    const input = addFuelTestingSchema.parse(body);
    const data = await addFuelTesting(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

