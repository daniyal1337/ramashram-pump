import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import {
  createUploadSchema,
  MAX_UPLOAD_SIZE_BYTES,
  resolveUploadFileKind,
  reviewUploadSchema,
} from "./uploads.schema";
import {
  buildUploadsOverviewData,
  serializeUploadBatch,
  type UploadBatchRowLike,
} from "./uploads.service";

function makeBatch(
  overrides: Partial<UploadBatchRowLike> = {},
): UploadBatchRowLike {
  return {
    id: "batch-1",
    stationId: "station-1",
    category: "Daily register",
    fileName: "register-dec.xlsx",
    fileUrl: "/uploads/register-dec.xlsx",
    kind: "Excel",
    sizeKb: 120,
    status: "STAGED",
    uploadedById: "user-1",
    reviewedById: null,
    reviewedAt: null,
    createdAt: new Date("2026-12-29T08:00:00.000Z"),
    uploadedBy: { id: "user-1", fullName: "Owner User" },
    reviewedBy: null,
    rows: [],
    ...overrides,
  };
}

describe("uploads.schema", () => {
  it("resolves supported file kinds case-insensitively", () => {
    expect(resolveUploadFileKind("report.xlsx")).toBe("Excel");
    expect(resolveUploadFileKind("report.XLS")).toBe("Excel");
    expect(resolveUploadFileKind("data.csv")).toBe("CSV");
    expect(resolveUploadFileKind("invoice.pdf")).toBe("PDF");
    expect(resolveUploadFileKind("scan.jpg")).toBe("Image");
    expect(resolveUploadFileKind("scan.jpeg")).toBe("Image");
    expect(resolveUploadFileKind("scan.png")).toBe("Image");
    expect(resolveUploadFileKind("scan.webp")).toBe("Image");
    expect(resolveUploadFileKind("script.exe")).toBeNull();
    expect(resolveUploadFileKind("noext")).toBeNull();
  });

  it("validates createUploadSchema category, extension, and 5 MB limit", () => {
    const valid = createUploadSchema.parse({
      fileName: "meter-readings.csv",
      category: "Meter readings",
      sizeBytes: 2048,
      fileUrl: "/uploads/meter-readings.csv",
    });
    expect(valid.fileName).toBe("meter-readings.csv");

    expect(() =>
      createUploadSchema.parse({
        fileName: "malware.exe",
        category: "Other",
        sizeBytes: 1024,
      }),
    ).toThrow();

    expect(() =>
      createUploadSchema.parse({
        fileName: "big.pdf",
        category: "Fuel invoice",
        sizeBytes: MAX_UPLOAD_SIZE_BYTES + 1,
      }),
    ).toThrow();

    expect(() =>
      createUploadSchema.parse({
        fileName: "data.csv",
        category: "Invalid category",
        sizeBytes: 1024,
      }),
    ).toThrow();
  });

  it("validates reviewUploadSchema", () => {
    expect(reviewUploadSchema.parse({ action: "APPROVE" })).toEqual({
      action: "APPROVE",
    });
    expect(
      reviewUploadSchema.parse({ action: "REJECT", reason: "Bad totals" }),
    ).toEqual({ action: "REJECT", reason: "Bad totals" });
    expect(() => reviewUploadSchema.parse({ action: "DELETE" })).toThrow();
  });
});

describe("uploads.service helpers", () => {
  it("builds overview KPIs and sorts newest first", () => {
    const batches = [
      makeBatch({
        id: "b-1",
        status: "APPROVED",
        createdAt: new Date("2026-12-27T08:00:00.000Z"),
      }),
      makeBatch({
        id: "b-2",
        status: "STAGED",
        createdAt: new Date("2026-12-29T10:00:00.000Z"),
        rows: [
          { id: "r-1", validationStatus: "VALID", errorMessage: null },
          { id: "r-2", validationStatus: "ERROR", errorMessage: "Missing date" },
        ],
      }),
      makeBatch({
        id: "b-3",
        status: "REJECTED",
        createdAt: new Date("2026-12-28T08:00:00.000Z"),
      }),
    ];

    const overview = buildUploadsOverviewData(batches);
    expect(overview.summary).toEqual({
      filesUploadedCount: 3,
      importedCount: 1,
      needsReviewCount: 1,
      failedCount: 1,
    });
    expect(overview.uploads.map((u) => u.id)).toEqual(["b-2", "b-3", "b-1"]);
    expect(overview.uploads[0]?.rowCount).toBe(2);
    expect(overview.uploads[0]?.errorRowCount).toBe(1);
    expect(overview.uploads[0]?.errorMessage).toBe("Missing date");
  });

  it("serializes upload batch fields accurately", () => {
    const serialized = serializeUploadBatch(makeBatch());
    expect(serialized.fileType).toBe("Excel");
    expect(serialized.sizeBytes).toBe(120 * 1024);
    expect(serialized.uploadedBy).toEqual({ id: "user-1", name: "Owner User" });
    expect(serialized.status).toBe("STAGED");
  });
});

