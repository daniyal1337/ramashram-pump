import { loginSchema } from "@/server/modules/auth/auth.schema";
import { loginUser } from "@/server/modules/auth/auth.service";
import { handleApiError, jsonOk } from "@/server/utils/http";

export async function POST(req: Request) {
  try {
    const body: unknown = await req.json();
    const input = loginSchema.parse(body);

    const forwardedFor = req.headers.get("x-forwarded-for");
    const ipAddress = forwardedFor ? (forwardedFor.split(",")[0]?.trim() ?? null) : null;
    const userAgent = req.headers.get("user-agent");

    const result = await loginUser(input, { ipAddress, userAgent });
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}

