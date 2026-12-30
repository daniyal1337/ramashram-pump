import { type NextRequest } from "next/server";
import { requirePermission } from "@/server/modules/auth/session";
import { createUploadSchema } from "@/server/modules/uploads/uploads.schema";
import { createUploadBatch } from "@/server/modules/uploads/uploads.service";
import { handleApiError, jsonCreated } from "@/server/utils/http";

export async function POST(req: NextRequest) {
  try {
    const ctx = await requirePermission("uploads:write", req);
    const contentType = req.headers.get("content-type") ?? "";

    let rawInput: unknown;
    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const category = formData.get("category");
      const fileUrl = formData.get("fileUrl");
      if (!(file instanceof File)) {
        rawInput = { fileName: "", category, sizeBytes: 0 };
      } else {
        rawInput = {
          fileName: file.name,
          category: typeof category === "string" ? category : "",
          sizeBytes: file.size,
          fileUrl: typeof fileUrl === "string" ? fileUrl : null,
        };
      }
    } else {
      rawInput = await req.json();
    }

    const input = createUploadSchema.parse(rawInput);
    const created = await createUploadBatch(ctx, input);
    return jsonCreated(created);
  } catch (err) {
    return handleApiError(err);
  }
}

