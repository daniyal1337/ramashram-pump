import { requirePermission } from "@/server/modules/auth/session";
import { createDrawerEntrySchema } from "@/server/modules/cash/cash.schema";
import { recordDrawerEntry } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: Request) {
  try {
    const ctx = await requirePermission("cash:drawer_mutate");
    const body: unknown = await req.json();
    const input = createDrawerEntrySchema.parse(body);
    const data = await recordDrawerEntry(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

