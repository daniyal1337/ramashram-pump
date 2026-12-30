import "server-only";

import { getDb } from "@/server/db";
import {
  assertPermission,
  assertSameStation,
  type AuthContext,
} from "@/server/modules/auth/rbac";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/server/utils/errors";
import {
  resolveUploadFileKind,
  type CreateUploadInput,
  type ReviewUploadInput,
  type UploadFileKind,
} from "./uploads.schema";

export type UploadBatchStatusDto = "STAGED" | "APPROVED" | "REJECTED";

export interface UploadRowSummaryLike {
  id: string;
  validationStatus: "VALID" | "ERROR";
  errorMessage: string | null;
}

export interface UploadBatchRowLike {
  id: string;
  stationId: string;
  category: string;
  fileName: string;
  fileUrl: string | null;
  kind: string;
  sizeKb: number;
  status: UploadBatchStatusDto;
  uploadedById: string;
  reviewedById: string | null;
  reviewedAt: Date | null;
  createdAt: Date;
  uploadedBy?: { id: string; fullName: string } | null;
  reviewedBy?: { id: string; fullName: string } | null;
  rows?: ReadonlyArray<UploadRowSummaryLike>;
}

export interface SerializedUploadBatch {
  id: string;
  fileName: string;
  fileType: UploadFileKind;
  sizeKb: number;
  sizeBytes: number;
  category: string;
  uploadedAt: string;
  uploadedBy: {
    id: string;
    name: string;
  };
  reviewedBy: {
    id: string;
    name: string;
  } | null;
  reviewedAt: string | null;
  rowCount: number;
  errorRowCount: number;
  status: UploadBatchStatusDto;
  errorMessage: string | null;
  fileUrl: string | null;
}

export interface UploadsOverviewResponse {
  summary: {
    filesUploadedCount: number;
    importedCount: number;
    needsReviewCount: number;
    failedCount: number;
  };
  uploads: SerializedUploadBatch[];
}

function normalizeKind(raw: string): UploadFileKind {
  if (raw === "PDF" || raw === "Excel" || raw === "CSV" || raw === "Image") {
    return raw;
  }
  return "CSV";
}

export function serializeUploadBatch(
  row: UploadBatchRowLike,
): SerializedUploadBatch {
  const batchRows = row.rows ?? [];
  const errorRows = batchRows.filter((r) => r.validationStatus === "ERROR");
  const firstError =
    errorRows.find((r) => r.errorMessage !== null && r.errorMessage.trim().length > 0)
      ?.errorMessage ?? null;

  return {
    id: row.id,
    fileName: row.fileName,
    fileType: normalizeKind(row.kind),
    sizeKb: row.sizeKb,
    sizeBytes: row.sizeKb * 1024,
    category: row.category,
    uploadedAt: row.createdAt.toISOString(),
    uploadedBy: {
      id: row.uploadedBy?.id ?? row.uploadedById,
      name: row.uploadedBy?.fullName ?? "Unknown",
    },
    reviewedBy: row.reviewedBy
      ? {
          id: row.reviewedBy.id,
          name: row.reviewedBy.fullName,
        }
      : null,
    reviewedAt: row.reviewedAt ? row.reviewedAt.toISOString() : null,
    rowCount: batchRows.length,
    errorRowCount: errorRows.length,
    status: row.status,
    errorMessage: firstError,
    fileUrl: row.fileUrl,
  };
}

export function buildUploadsOverviewData(
  batches: ReadonlyArray<UploadBatchRowLike>,
): UploadsOverviewResponse {
  const sorted = [...batches].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
  );

  let importedCount = 0;
  let needsReviewCount = 0;
  let failedCount = 0;

  for (const b of sorted) {
    if (b.status === "APPROVED") {
      importedCount += 1;
    } else if (b.status === "STAGED") {
      needsReviewCount += 1;
    } else if (b.status === "REJECTED") {
      failedCount += 1;
    }
  }

  return {
    summary: {
      filesUploadedCount: sorted.length,
      importedCount,
      needsReviewCount,
      failedCount,
    },
    uploads: sorted.map(serializeUploadBatch),
  };
}

const batchInclude = {
  uploadedBy: { select: { id: true, fullName: true } },
  reviewedBy: { select: { id: true, fullName: true } },
  rows: {
    select: {
      id: true,
      validationStatus: true,
      errorMessage: true,
    },
    orderBy: { rowNum: "asc" as const },
  },
};

export async function getUploadsOverview(
  ctx: AuthContext,
): Promise<UploadsOverviewResponse> {
  assertPermission(ctx, "uploads:read");

  const db = getDb();
  const batches = await db.uploadBatch.findMany({
    where: { stationId: ctx.stationId },
    include: batchInclude,
    orderBy: { createdAt: "desc" },
  });

  return buildUploadsOverviewData(batches);
}

export async function createUploadBatch(
  ctx: AuthContext,
  input: CreateUploadInput,
): Promise<SerializedUploadBatch> {
  assertPermission(ctx, "uploads:write");

  const kind = resolveUploadFileKind(input.fileName);
  if (kind === null) {
    throw new ValidationError(
      "Unsupported file type. Allowed: .xlsx, .xls, .csv, .pdf, .jpg, .jpeg, .png, .webp.",
    );
  }

  const sizeKb = Math.max(1, Math.ceil(input.sizeBytes / 1024));
  const db = getDb();

  const created = await db.$transaction(async (tx) => {
    const batch = await tx.uploadBatch.create({
      data: {
        stationId: ctx.stationId,
        category: input.category,
        fileName: input.fileName,
        fileUrl: input.fileUrl ?? null,
        kind,
        sizeKb,
        status: "STAGED",
        uploadedById: ctx.userId,
        ...(input.rows && input.rows.length > 0
          ? {
              rows: {
                create: input.rows.map((r) => ({
                  rowNum: r.rowNum,
                  rawPayload: r.rawPayload as object,
                  validationStatus: r.validationStatus,
                  errorMessage: r.errorMessage ?? null,
                })),
              },
            }
          : {}),
      },
      include: batchInclude,
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action: "UPLOAD_BATCH_CREATED",
        entityType: "UploadBatch",
        entityId: batch.id,
        afterState: {
          id: batch.id,
          fileName: batch.fileName,
          kind: batch.kind,
          category: batch.category,
          sizeKb: batch.sizeKb,
          status: batch.status,
          rowCount: batch.rows.length,
        },
      },
    });

    return batch;
  });

  return serializeUploadBatch(created);
}

export async function reviewUploadBatch(
  ctx: AuthContext,
  batchId: string,
  input: ReviewUploadInput,
): Promise<SerializedUploadBatch> {
  assertPermission(ctx, "uploads:review");

  const db = getDb();

  const updated = await db.$transaction(async (tx) => {
    const existing = await tx.uploadBatch.findUnique({
      where: { id: batchId },
      include: batchInclude,
    });

    if (!existing) {
      throw new NotFoundError("Upload batch not found.");
    }
    assertSameStation(ctx, existing.stationId);

    if (existing.status !== "STAGED") {
      throw new ConflictError(
        `Upload batch cannot be reviewed because its current status is '${existing.status}'. Only 'STAGED' batches can be reviewed.`,
      );
    }

    const nextStatus: UploadBatchStatusDto =
      input.action === "APPROVE" ? "APPROVED" : "REJECTED";
    const reviewedAt = new Date();

    const saved = await tx.uploadBatch.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        reviewedById: ctx.userId,
        reviewedAt,
      },
      include: batchInclude,
    });

    await tx.auditLog.create({
      data: {
        stationId: ctx.stationId,
        actorId: ctx.userId,
        action:
          input.action === "APPROVE"
            ? "UPLOAD_BATCH_APPROVED"
            : "UPLOAD_BATCH_REJECTED",
        entityType: "UploadBatch",
        entityId: saved.id,
        beforeState: {
          status: existing.status,
          reviewedById: existing.reviewedById,
          reviewedAt: existing.reviewedAt?.toISOString() ?? null,
        },
        afterState: {
          status: saved.status,
          reviewedById: saved.reviewedById,
          reviewedAt: saved.reviewedAt?.toISOString() ?? null,
          reason: input.reason ?? null,
        },
      },
    });

    return saved;
  });

  return serializeUploadBatch(updated);
}

