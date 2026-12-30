import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { remindersOverviewQuerySchema } from "@/server/modules/reminders/reminders.schema";
import { getRemindersOverview } from "@/server/modules/reminders/reminders.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("reminders:read");
    const searchParams = Object.fromEntries(req.nextUrl.searchParams.entries());
    const query = remindersOverviewQuerySchema.parse(searchParams);
    const data = await getRemindersOverview(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

