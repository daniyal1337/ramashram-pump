import "server-only";

import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { AppError } from "./errors";

export function jsonOk<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data }, { status: 200, ...init });
}

export function jsonCreated<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data }, { status: 201, ...init });
}

function getPrismaErrorCode(err: unknown): string | null {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code: unknown }).code;
    return typeof code === "string" ? code : null;
  }
  return null;
}

export function handleApiError(err: unknown): NextResponse {
  if (err instanceof AppError) {
    return NextResponse.json(
      {
        ok: false,
        error: err.message,
        code: err.code,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
      { status: err.statusCode },
    );
  }

  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        ok: false,
        error: "Validation failed.",
        code: "VALIDATION_ERROR",
        details: err.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  const prismaCode = getPrismaErrorCode(err);
  if (prismaCode === "P2002") {
    return NextResponse.json(
      { ok: false, error: "A record with that unique value already exists.", code: "CONFLICT" },
      { status: 409 },
    );
  }
  if (prismaCode === "P2025") {
    return NextResponse.json(
      { ok: false, error: "Requested record was not found.", code: "NOT_FOUND" },
      { status: 404 },
    );
  }

  console.error("[API_ERROR]", err);
  return NextResponse.json(
    { ok: false, error: "Internal server error.", code: "INTERNAL_ERROR" },
    { status: 500 },
  );
}

