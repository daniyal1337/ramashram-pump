import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { removeAssignment } from "@/server/modules/assignments/assignments.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("assignments:write");
    const { id } = await context.params;
    const data = await removeAssignment(ctx, id);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

