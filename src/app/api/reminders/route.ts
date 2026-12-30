import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createReminderSchema } from "@/server/modules/reminders/reminders.schema";
import { createReminder } from "@/server/modules/reminders/reminders.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("reminders:write");
    const body = await req.json();
    const input = createReminderSchema.parse(body);
    const data = await createReminder(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

