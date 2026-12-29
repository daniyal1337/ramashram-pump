import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { employeesOverviewQuerySchema } from "@/server/modules/employees/employees.schema";
import { getEmployeesOverview } from "@/server/modules/employees/employees.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("employees:read");
    const sp = req.nextUrl.searchParams;
    const query = employeesOverviewQuerySchema.parse({
      month: sp.get("month") ?? undefined,
      search: sp.get("search") ?? undefined,
      role: sp.get("role") ?? undefined,
    });
    const data = await getEmployeesOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

