import { requirePermission } from "@/server/modules/auth/session";
import { reverseDrawerEntrySchema } from "@/server/modules/cash/cash.schema";
import { reverseDrawerEntry } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("cash:drawer_reverse");
    const { id } = await context.params;
    const body: unknown = await req.json();
    const input = reverseDrawerEntrySchema.parse(body);
    const data = await reverseDrawerEntry(ctx, id, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

