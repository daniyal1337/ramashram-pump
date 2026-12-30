import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createTaskSchema } from "@/server/modules/tasks/tasks.schema";
import { createTask } from "@/server/modules/tasks/tasks.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("tasks:assign");
    const body = await req.json();
    const input = createTaskSchema.parse(body);
    const task = await createTask(ctx, input);
    return jsonCreated(task);
  } catch (err) {
    return handleApiError(err);
  }
}

