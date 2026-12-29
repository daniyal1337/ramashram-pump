import { requirePermission } from "@/server/modules/auth/session";
import { reconcileDrawerSchema } from "@/server/modules/cash/cash.schema";
import { reconcileDrawer } from "@/server/modules/cash/cash.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(req: Request) {
  try {
    const ctx = await requirePermission("cash:drawer_mutate");
    const body: unknown = await req.json();
    const input = reconcileDrawerSchema.parse(body);
    const data = await reconcileDrawer(ctx, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

