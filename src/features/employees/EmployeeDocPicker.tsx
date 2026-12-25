"use client";

import * as React from "react";
import { Eye, FileText, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/shared/kit";
import { cn } from "@/lib/utils";
import type { EmpDocument } from "@/data/types";

/** All of an employee's documents, combined into one PDF. */
export const ALL_DOCS_NAME = "All Documents (combined PDF)";

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB

export function isAllowedDocFile(file: Pick<File, "type" | "name">): boolean {
  const type = file.type.toLowerCase();
  if (type === "application/pdf" || type.startsWith("image/")) return true;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return ["pdf", "png", "jpg", "jpeg", "webp"].includes(ext);
}

/** New-employee upload: PDF only. */
export function isPdfUpload(file: Pick<File, "type" | "name">): boolean {
  return isPdfFile(file.type.toLowerCase(), file.name);
}

export function isPdfFile(fileType?: string, fileName?: string): boolean {
  return fileType === "application/pdf" || (fileName?.toLowerCase().endsWith(".pdf") ?? false);
}

export function formatBytes(bytes?: number): string {
  if (!bytes) return "";
  return bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export interface DraftDoc {
  name: string;
  fileName?: string;
  fileType?: string;
  fileSize?: number;
  fileUrl?: string;
}

export function initialDraftDoc(): DraftDoc {
  return { name: ALL_DOCS_NAME };
}

export function toEmpDocument(draft: DraftDoc, uploadedOn: string): EmpDocument {
  return draft.fileName && draft.fileUrl
    ? {
        name: draft.name,
        status: "pending",
        uploadedOn,
        fileName: draft.fileName,
        fileType: draft.fileType ?? "application/octet-stream",
        fileSize: draft.fileSize ?? 0,
        fileUrl: draft.fileUrl,
      }
    : { name: draft.name, status: "missing", uploadedOn: null };
}

/** Required: all employee documents uploaded together as one PDF. */
export function EmployeeDocPicker({
  doc,
  onChange,
  invalid,
}: {
  doc: DraftDoc;
  onChange: React.Dispatch<React.SetStateAction<DraftDoc>>;
  invalid?: boolean;
}) {
  const attach = (file: File | undefined) => {
    if (!file) return;
    if (!isPdfUpload(file)) {
      toast.error("Only a PDF file is allowed. Combine all documents into one PDF.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("File must be 10 MB or smaller.");
      return;
    }
    if (doc.fileUrl) URL.revokeObjectURL(doc.fileUrl);
    const fileUrl = URL.createObjectURL(file);
    onChange((prev) => ({
      ...prev,
      fileName: file.name,
      fileType: "application/pdf",
      fileSize: file.size,
      fileUrl,
    }));
    toast.success("Documents PDF attached");
  };

  const clearFile = () => {
    if (doc.fileUrl) URL.revokeObjectURL(doc.fileUrl);
    onChange((prev) => ({ name: prev.name }));
  };

  return (
    <div
      className={cn(
        "space-y-2.5 rounded-xl border bg-muted/30 p-3",
        invalid && !doc.fileUrl && "border-danger",
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-foreground">
            Upload All Documents<span className="ml-0.5 text-danger">*</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            Aadhaar, PAN, licence, address proof etc. combined in one PDF · max 10 MB
          </div>
        </div>
        <Pill tone={doc.fileUrl ? "success" : "muted"}>
          {doc.fileUrl ? "Attached" : "Not attached"}
        </Pill>
      </div>


      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="grid size-9 shrink-0 place-items-center rounded border bg-muted text-muted-foreground">
              <FileText className={cn("size-4", doc.fileUrl && "text-primary")} />
            </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground">{doc.name}</div>
            {doc.fileName ? (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="max-w-[160px] truncate">{doc.fileName}</span>
                <Pill tone="primary">PDF</Pill>
                {doc.fileSize ? <span>{formatBytes(doc.fileSize)}</span> : null}
              </div>
            ) : (
              <div className={cn("text-[11px]", invalid ? "text-danger" : "text-muted-foreground")}>
                Required · upload one PDF with all documents
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {doc.fileUrl && (
            <>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Preview ${doc.name}`}
                onClick={() => window.open(doc.fileUrl, "_blank", "noopener,noreferrer")}
              >
                <Eye className="size-3.5" />
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                aria-label={`Remove ${doc.name}`}
                onClick={clearFile}
              >
                <Trash2 className="size-3.5 text-danger" />
              </Button>
            </>
          )}
          <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2.5 text-xs font-medium hover:bg-muted">
            <Upload className="size-3.5" />
            <span>{doc.fileUrl ? "Replace" : "Upload"}</span>
            <input
              type="file"
              accept="application/pdf,.pdf"
              aria-label={`Upload ${doc.name}`}
              className="sr-only"
              onChange={(e) => {
                attach(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
        </div>
      </div>

    </div>
  );
}
