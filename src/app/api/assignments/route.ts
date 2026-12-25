import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { assignPairSchema } from "@/server/modules/assignments/assignments.schema";
import { assignCaToPair } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("assignments:write");
    const body = assignPairSchema.parse(await req.json());
    const data = await assignCaToPair(ctx, body);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

