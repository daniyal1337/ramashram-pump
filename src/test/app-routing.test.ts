import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NAV } from "@/components/layout/nav";

const appDir = path.resolve(__dirname, "../app");

describe("App routing", () => {
  it.each(NAV.map((item) => item.to))("has a page for %s", (to) => {
    expect(existsSync(path.join(appDir, to, "page.tsx"))).toBe(true);
  });
});
