import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  taskIdParamSchema,
  updateTaskStatusSchema,
} from "@/server/modules/tasks/tasks.schema";
import { updateTaskStatus } from "@/server/modules/tasks/tasks.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(req);
    const params = taskIdParamSchema.parse(await context.params);
    const body = await req.json();
    const input = updateTaskStatusSchema.parse(body);
    const task = await updateTaskStatus(ctx, params.id, input);
    return jsonOk(task);
  } catch (err) {
    return handleApiError(err);
  }
}

