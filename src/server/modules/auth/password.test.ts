import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";
import { generateSessionToken, hashSessionToken } from "./token";

describe("password hashing", () => {
  it("hashes passwords with random salts and verifies accurately", () => {
    const first = hashPassword("StrongPass@123");
    const second = hashPassword("StrongPass@123");

    expect(first).not.toBe(second);
    expect(first.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("StrongPass@123", first)).toBe(true);
    expect(verifyPassword("StrongPass@123", second)).toBe(true);
    expect(verifyPassword("WrongPass@123", first)).toBe(false);
  });

  it("rejects malformed stored hashes safely", () => {
    expect(verifyPassword("anything", "")).toBe(false);
    expect(verifyPassword("anything", "bcrypt$bad")).toBe(false);
    expect(verifyPassword("anything", "scrypt$16384$8$1$abc")).toBe(false);
  });
});

describe("session tokens", () => {
  it("generates unique opaque tokens and deterministic SHA-256 hashes", () => {
    const a = generateSessionToken();
    const b = generateSessionToken();
    expect(a).not.toBe(b);
    expect(a.length).toBeGreaterThanOrEqual(32);

    const hashA1 = hashSessionToken(a);
    const hashA2 = hashSessionToken(a);
    expect(hashA1).toBe(hashA2);
    expect(hashA1).toHaveLength(64);
    expect(hashA1).not.toBe(a);
  });
});

