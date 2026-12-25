import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createHandoverSchema } from "@/server/modules/assignments/assignments.schema";
import { createMidShiftHandover } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("handovers:create");
    const body = createHandoverSchema.parse(await req.json());
    const data = await createMidShiftHandover(ctx, body);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

