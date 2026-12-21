"use client";

import * as React from "react";
import { Eye, FileText, Image as ImageIcon, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NativeSelect, Pill } from "@/components/shared/kit";
import { cn } from "@/lib/utils";
import type { EmpDocument } from "@/data/types";

/** Document types the single upload can be filed as. */
export const DOC_TYPE_OPTIONS = [
  "Aadhaar Card",
  "PAN Card",
  "Driving Licence",
  "Voter ID",
  "Address Proof",
] as const;

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export function isAllowedDocFile(file: Pick<File, "type" | "name">): boolean {
  const type = file.type.toLowerCase();
  if (type === "application/pdf" || type.startsWith("image/")) return true;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return ["pdf", "png", "jpg", "jpeg", "webp"].includes(ext);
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
  return { name: DOC_TYPE_OPTIONS[0] };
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

/** One required document: pick its type, then attach a single PDF or image. */
export function EmployeeDocPicker({
  doc,
  onChange,
  invalid,
}: {
  doc: DraftDoc;
  onChange: React.Dispatch<React.SetStateAction<DraftDoc>>;
  invalid?: boolean;
}) {
  const [preview, setPreview] = React.useState(false);

  const attach = (file: File | undefined) => {
    if (!file) return;
    if (!isAllowedDocFile(file)) {
      toast.error("Only PDF or image files (JPG, PNG, WEBP) are allowed.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("File must be 5 MB or smaller.");
      return;
    }
    if (doc.fileUrl) URL.revokeObjectURL(doc.fileUrl);
    const fileUrl = URL.createObjectURL(file);
    onChange((prev) => ({
      ...prev,
      fileName: file.name,
      fileType: file.type,
      fileSize: file.size,
      fileUrl,
    }));
    toast.success(`${doc.name} attached`);
  };

  const clearFile = () => {
    if (doc.fileUrl) URL.revokeObjectURL(doc.fileUrl);
    onChange((prev) => ({ name: prev.name }));
  };

  const pdf = isPdfFile(doc.fileType, doc.fileName);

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
            Employee Document<span className="ml-0.5 text-danger">*</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            One file · PDF, JPG, PNG or WEBP · max 5 MB
          </div>
        </div>
        <Pill tone={doc.fileUrl ? "success" : "muted"}>
          {doc.fileUrl ? "Attached" : "Not attached"}
        </Pill>
      </div>

      <NativeSelect
        aria-label="Document type"
        className="h-9 text-xs"
        value={doc.name}
        onChange={(e) => {
          const name = e.target.value;
          onChange((prev) => ({ ...prev, name }));
        }}
      >
        {DOC_TYPE_OPTIONS.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </NativeSelect>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-card px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {doc.fileUrl && !pdf ? (
            <img
              src={doc.fileUrl}
              alt={doc.name}
              className="size-9 shrink-0 rounded border object-cover"
            />
          ) : (
            <div className="grid size-9 shrink-0 place-items-center rounded border bg-muted text-muted-foreground">
              {doc.fileUrl ? (
                <FileText className="size-4 text-primary" />
              ) : (
                <ImageIcon className="size-4" />
              )}
            </div>
          )}
          <div className="min-w-0">
            <div className="text-xs font-medium text-foreground">{doc.name}</div>
            {doc.fileName ? (
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="max-w-[160px] truncate">{doc.fileName}</span>
                <Pill tone={pdf ? "primary" : "accent"}>{pdf ? "PDF" : "Image"}</Pill>
                {doc.fileSize ? <span>{formatBytes(doc.fileSize)}</span> : null}
              </div>
            ) : (
              <div className={cn("text-[11px]", invalid ? "text-danger" : "text-muted-foreground")}>
                Required · upload a PDF or photo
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
                onClick={() =>
                  pdf ? window.open(doc.fileUrl, "_blank", "noopener,noreferrer") : setPreview(true)
                }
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
              accept="application/pdf,image/*"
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

      {preview && doc.fileUrl && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-foreground/60 p-4"
          onClick={() => setPreview(false)}
        >
          <div
            className="max-w-lg rounded-xl border bg-card p-3 shadow-raised"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
              <span>
                {doc.name} · {doc.fileName}
              </span>
              <Button type="button" size="sm" variant="outline" onClick={() => setPreview(false)}>
                Close
              </Button>
            </div>
            <img
              src={doc.fileUrl}
              alt={doc.name}
              className="max-h-[70vh] w-full rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
