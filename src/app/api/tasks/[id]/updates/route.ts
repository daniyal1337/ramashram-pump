import { type NextRequest } from "next/server";
import { requireAuth } from "@/server/modules/auth/session";
import {
  createTaskUpdateSchema,
  taskIdParamSchema,
} from "@/server/modules/tasks/tasks.schema";
import { addTaskUpdate } from "@/server/modules/tasks/tasks.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requireAuth(req);
    const params = taskIdParamSchema.parse(await context.params);
    const body = await req.json();
    const input = createTaskUpdateSchema.parse(body);
    const update = await addTaskUpdate(ctx, params.id, input);
    return jsonCreated(update);
  } catch (err) {
    return handleApiError(err);
  }
}

