import { createHash, randomBytes } from "node:crypto";

export const SESSION_COOKIE_NAME = "ramashram_session";
export const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/** Generates a cryptographically strong opaque session token for HTTP-only cookies. */
export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}

/** SHA-256 hex digest stored in MySQL `sessions.token_hash` so raw tokens are never persisted. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

