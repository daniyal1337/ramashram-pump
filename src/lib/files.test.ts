import { describe, expect, it } from "vitest";
import { parseMeterCsv, validateAttachment } from "./files";

describe("parseMeterCsv", () => {
  it("reads Excel-style CSV text", () => {
    expect(parseMeterCsv("\uFEFFNozzle,Shift,Closing\r\np1-n1,2,1500.5\r\n\r\n")).toEqual([
      { nozzleId: "P1-N1", shift: 2, closing: 1500.5 },
    ]);
  });
  it.each([
    ["wrong columns", "a,b,c\nP1-N1,1,5", /columns/],
    ["no rows", "nozzle,shift,closing\n", /no meter readings/],
    ["unknown nozzle", "nozzle,shift,closing\nP9-N1,1,5", /row 2/],
    ["missing closing", "nozzle,shift,closing\nP1-N1,1,", /row 2/],
    ["duplicate", "nozzle,shift,closing\nP1-N1,1,5\nP1-N1,1,6", /Duplicate/],
  ])("rejects %s", (_name, text, message) => {
    expect(() => parseMeterCsv(text)).toThrow(message);
  });
});

describe("validateAttachment", () => {
  it("accepts photos and rejects empty, large or unsupported files", () => {
    const file = { name: "slip.JPG", type: "image/jpeg", size: 10 };
    expect(validateAttachment(file)).toBeNull();
    expect(validateAttachment({ ...file, size: 0 })).toContain("5 MB");
    expect(validateAttachment({ ...file, size: 6_000_000 })).toContain("5 MB");
    expect(validateAttachment({ ...file, name: "a.exe" })).toContain("Choose PDF");
  });
});
