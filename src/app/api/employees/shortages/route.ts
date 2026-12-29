import { type NextRequest } from "next/server";
import { requireAuth, requirePermission } from "@/server/modules/auth/session";
import {
  createBalanceShortageSchema,
  shortagesQuerySchema,
} from "@/server/modules/employees/employees.schema";
import {
  addBalanceShortage,
  getShortageRegister,
} from "@/server/modules/employees/employees.service";
import { handleApiError, jsonCreated, jsonOk } from "@/server/utils/http";

export async function GET(req: NextRequest) {
  try {
    const ctx = await requirePermission("employees:read");
    const sp = req.nextUrl.searchParams;
    const query = shortagesQuerySchema.parse({
      month: sp.get("month") ?? undefined,
      role: sp.get("role") ?? undefined,
      search: sp.get("search") ?? undefined,
    });
    const data = await getShortageRegister(ctx, query);
    return jsonOk(data);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const ctx = await requireAuth();
    const body = await req.json();
    const input = createBalanceShortageSchema.parse(body);
    const data = await addBalanceShortage(ctx, input);
    return jsonCreated(data);
  } catch (err) {
    return handleApiError(err);
  }
}

