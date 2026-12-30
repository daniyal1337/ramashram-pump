import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import {
  reviewUploadSchema,
  uploadIdParamSchema,
} from "@/server/modules/uploads/uploads.schema";
import { reviewUploadBatch } from "@/server/modules/uploads/uploads.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const ctx = await requirePermission("uploads:review", req);
    const { id } = uploadIdParamSchema.parse(await context.params);
    const body: unknown = await req.json();
    const input = reviewUploadSchema.parse(body);
    const updated = await reviewUploadBatch(ctx, id, input);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}

