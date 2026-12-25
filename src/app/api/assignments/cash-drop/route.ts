import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { createCashDropSchema } from "@/server/modules/assignments/assignments.schema";
import { createMidShiftCashDrop } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuth();
    const body = createCashDropSchema.parse(await req.json());
    const data = await createMidShiftCashDrop(ctx, body);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

