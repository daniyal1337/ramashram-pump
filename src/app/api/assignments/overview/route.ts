import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { assignmentsOverviewQuerySchema } from "@/server/modules/assignments/assignments.schema";
import { getAssignmentsOverview } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("assignments:read");
    const sp = req.nextUrl.searchParams;
    const query = assignmentsOverviewQuerySchema.parse({
      shiftNumber: sp.get("shiftNumber") ?? undefined,
      businessDate: sp.get("businessDate") ?? undefined,
      pumpId: sp.get("pumpId") ?? undefined,
      caId: sp.get("caId") ?? undefined,
      fuelType: sp.get("fuelType") ?? undefined,
      status: sp.get("status") ?? undefined,
    });
    const data = await getAssignmentsOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

