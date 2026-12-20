import { requirePermission } from "@/server/modules/auth/session";
import { registerUser } from "@/server/modules/auth/auth.service";
import { registerUserSchema } from "@/server/modules/auth/auth.schema";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: Request) {
  try {
    // Only OWNER has `users:manage`
    const ctx = await requirePermission("users:manage", req);
    const body: unknown = await req.json();
    const input = registerUserSchema.parse(body);

    const user = await registerUser(ctx, input);
    return jsonCreated({ user });
  } catch (err) {
    return handleApiError(err);
  }
}

