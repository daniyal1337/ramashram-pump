import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import {
  reminderIdParamSchema,
  updateReminderStatusSchema,
} from "@/server/modules/reminders/reminders.schema";
import { updateReminderStatus } from "@/server/modules/reminders/reminders.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("reminders:write");
    const params = await context.params;
    const { id } = reminderIdParamSchema.parse(params);
    const body = await req.json();
    const input = updateReminderStatusSchema.parse(body);
    const data = await updateReminderStatus(ctx, id, input);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

