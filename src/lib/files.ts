import type { Attachment, MeterRow } from "@/data/types";

const MAX_FILE_BYTES = 5 * 1024 * 1024;

export function validateAttachment(file: Pick<File, "name" | "type" | "size">): string | null {
  if (file.size <= 0 || file.size > MAX_FILE_BYTES)
    return "Choose a non-empty file no larger than 5 MB.";
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (!["pdf", "jpg", "jpeg", "png", "webp", "csv", "xlsx", "xls"].includes(ext ?? ""))
    return "Choose PDF, JPG, PNG, WEBP, CSV or Excel.";
  return null;
}

export async function readAttachment(file: File): Promise<Attachment> {
  const error = validateAttachment(file);
  if (error) throw new Error(error);
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === "string"
        ? resolve(reader.result)
        : reject(new Error("Unable to read file."));
    reader.onerror = () => reject(new Error("Unable to read file."));
    reader.readAsDataURL(file);
  });
  return { name: file.name, type: file.type, size: file.size, url };
}

/** Reads a CSV with the columns nozzle,shift,closing. */
export function parseMeterCsv(text: string): MeterRow[] {
  const lines = text
    .replace(/^\uFEFF/, "")
    .trim()
    .split(/\r?\n/);
  const header = lines
    .shift()
    ?.toLowerCase()
    .replaceAll('"', "")
    .split(",")
    .map((v) => v.trim());
  if (header?.join(",") !== "nozzle,shift,closing")
    throw new Error("CSV columns must be nozzle,shift,closing.");
  if (!lines.some((line) => line.trim())) throw new Error("The CSV has no meter readings.");
  const seen = new Set<string>();
  return lines
    .filter((line) => line.trim())
    .map((line, index) => {
      const cells = line
        .replaceAll('"', "")
        .split(",")
        .map((v) => v.trim());
      const nozzleId = cells[0]?.toUpperCase() ?? "";
      const shift = Number(cells[1]);
      const closing = Number(cells[2]);
      if (
        cells.length !== 3 ||
        !/^P[1-6]-N[1-4]$/.test(nozzleId) ||
        (shift !== 1 && shift !== 2 && shift !== 3) ||
        !cells[2] ||
        !Number.isFinite(closing) ||
        closing < 0
      )
        throw new Error(`Invalid meter reading on row ${index + 2}.`);
      const key = `${nozzleId}-${shift}`;
      if (seen.has(key)) throw new Error(`Duplicate meter on row ${index + 2}.`);
      seen.add(key);
      return { nozzleId, shift, closing };
    });
}
