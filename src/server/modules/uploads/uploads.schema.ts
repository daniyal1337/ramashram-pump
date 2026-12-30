import { z } from "zod";

export const MAX_UPLOAD_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_UPLOAD_SIZE_KB = Math.ceil(MAX_UPLOAD_SIZE_BYTES / 1024);

export const UPLOAD_CATEGORIES = [
  "Daily register",
  "Meter readings",
  "Credit ledger",
  "Fuel invoice",
  "Employee documents",
  "Other",
] as const;

export const uploadCategorySchema = z.enum(UPLOAD_CATEGORIES);
export type UploadCategory = z.infer<typeof uploadCategorySchema>;

export const UPLOAD_FILE_KINDS = ["PDF", "Excel", "CSV", "Image"] as const;
export type UploadFileKind = (typeof UPLOAD_FILE_KINDS)[number];

export const ALLOWED_UPLOAD_EXTENSIONS = [
  ".xlsx",
  ".xls",
  ".csv",
  ".pdf",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
] as const;

const EXTENSION_TO_KIND: Readonly<Record<string, UploadFileKind>> = {
  ".xlsx": "Excel",
  ".xls": "Excel",
  ".csv": "CSV",
  ".pdf": "PDF",
  ".jpg": "Image",
  ".jpeg": "Image",
  ".png": "Image",
  ".webp": "Image",
};

export function resolveUploadFileKind(fileName: string): UploadFileKind | null {
  const lower = fileName.trim().toLowerCase();
  const dotIdx = lower.lastIndexOf(".");
  if (dotIdx === -1) return null;
  const ext = lower.slice(dotIdx);
  return EXTENSION_TO_KIND[ext] ?? null;
}

export const uploadIdParamSchema = z.object({
  id: z.string().trim().min(1, "Upload id is required.").max(64),
});

export const uploadBatchRowInputSchema = z.object({
  rowNum: z.number().int().min(1),
  rawPayload: z.record(z.string(), z.unknown()),
  validationStatus: z.enum(["VALID", "ERROR"]).default("VALID"),
  errorMessage: z.string().trim().max(500).optional().nullable(),
});

export const createUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1, "File name is required.")
    .max(255)
    .refine((name) => resolveUploadFileKind(name) !== null, {
      message:
        "Unsupported file type. Allowed: .xlsx, .xls, .csv, .pdf, .jpg, .jpeg, .png, .webp.",
    }),
  category: uploadCategorySchema,
  sizeBytes: z
    .number()
    .int("File size must be an integer number of bytes.")
    .min(1, "File cannot be empty.")
    .max(MAX_UPLOAD_SIZE_BYTES, "File size must not exceed 5 MB."),
  fileUrl: z
    .string()
    .trim()
    .max(512)
    .refine(
      (val) =>
        val.startsWith("https://") ||
        val.startsWith("http://") ||
        val.startsWith("/"),
      { message: "File URL must be a valid relative or http(s) URL." },
    )
    .optional()
    .nullable(),
  rows: z.array(uploadBatchRowInputSchema).max(500).optional(),
});

export const reviewUploadSchema = z.object({
  action: z.enum(["APPROVE", "REJECT"]),
  reason: z.string().trim().max(500).optional().nullable(),
});

export type CreateUploadInput = z.infer<typeof createUploadSchema>;
export type ReviewUploadInput = z.infer<typeof reviewUploadSchema>;

