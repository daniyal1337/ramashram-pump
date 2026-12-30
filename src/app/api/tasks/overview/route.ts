import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import { tasksOverviewQuerySchema } from "@/server/modules/tasks/tasks.schema";
import { getTasksOverview } from "@/server/modules/tasks/tasks.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requireAuth(req);
    const searchParams = Object.fromEntries(req.nextUrl.searchParams.entries());
    const query = tasksOverviewQuerySchema.parse(searchParams);
    const data = await getTasksOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

