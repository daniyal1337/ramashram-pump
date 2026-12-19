"use client";

import * as React from "react";
import { Eye, FileText, Image as ImageIcon, Plus, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Pill } from "@/components/shared/kit";
import type { EmpDocument } from "@/data/types";

export const DEFAULT_DOC_NAMES = [
  "Photograph",
  "Aadhaar Card",
  "Address Proof",
  "Appointment Letter",
  "Police Verification",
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

export function initialDraftDocs(): DraftDoc[] {
  return DEFAULT_DOC_NAMES.map((name) => ({ name }));
}

export function toEmpDocuments(drafts: DraftDoc[], uploadedOn: string): EmpDocument[] {
  return drafts.map((d) =>
    d.fileName && d.fileUrl
      ? {
          name: d.name,
          status: "pending",
          uploadedOn,
          fileName: d.fileName,
          fileType: d.fileType ?? "application/octet-stream",
          fileSize: d.fileSize ?? 0,
          fileUrl: d.fileUrl,
        }
      : { name: d.name, status: "missing", uploadedOn: null },
  );
}

export function EmployeeDocPicker({
  docs,
  onChange,
}: {
  docs: DraftDoc[];
  onChange: React.Dispatch<React.SetStateAction<DraftDoc[]>>;
}) {
  const [customName, setCustomName] = React.useState("");
  const [preview, setPreview] = React.useState<DraftDoc | null>(null);

  const attach = (index: number, file: File | undefined) => {
    if (!file) return;
    if (!isAllowedDocFile(file)) {
      toast.error("Only PDF or image files (JPG, PNG, WEBP) are allowed.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("File must be 5 MB or smaller.");
      return;
    }
    const fileUrl = URL.createObjectURL(file);
    onChange((prev) =>
      prev.map((d, i) =>
        i === index
          ? { ...d, fileName: file.name, fileType: file.type, fileSize: file.size, fileUrl }
          : d,
      ),
    );
    toast.success(`${docs[index]?.name ?? "Document"} attached`);
  };

  const clearFile = (index: number) => {
    onChange((prev) => prev.map((d, i) => (i === index ? { name: d.name } : d)));
  };

  const addCustom = () => {
    const label = customName.trim();
    if (!label) return;
    if (docs.some((d) => d.name.toLowerCase() === label.toLowerCase())) {
      toast.error("That document label is already listed.");
      return;
    }
    onChange((prev) => [...prev, { name: label }]);
    setCustomName("");
  };

  const uploadedCount = docs.filter((d) => d.fileUrl).length;

  return (
    <div className="space-y-2.5 rounded-xl border bg-muted/30 p-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-foreground">
            Employee Documents (PDF or Image)
          </div>
          <div className="text-[11px] text-muted-foreground">
            Accepted: PDF, JPG, PNG, WEBP · max 5 MB each
          </div>
        </div>
        <Pill tone={uploadedCount ? "success" : "muted"}>
          {uploadedCount}/{docs.length} attached
        </Pill>
      </div>

      <div className="divide-y rounded-lg border bg-card">
        {docs.map((doc, idx) => {
          const pdf = isPdfFile(doc.fileType, doc.fileName);
          return (
            <div
              key={doc.name}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
            >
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
                      <span className="truncate max-w-[160px]">{doc.fileName}</span>
                      <Pill tone={pdf ? "primary" : "accent"}>{pdf ? "PDF" : "Image"}</Pill>
                      {doc.fileSize ? <span>{formatBytes(doc.fileSize)}</span> : null}
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground">
                      Optional · upload PDF or photo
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
                        pdf
                          ? window.open(doc.fileUrl, "_blank", "noopener,noreferrer")
                          : setPreview(doc)
                      }
                    >
                      <Eye className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      aria-label={`Remove ${doc.name}`}
                      onClick={() => clearFile(idx)}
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
                      attach(idx, e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex gap-2">
        <Input
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder="Add another document (e.g. PAN Card, Driving Licence)…"
          className="h-9 text-xs"
        />
        <Button type="button" size="sm" variant="outline" onClick={addCustom}>
          <Plus className="size-3.5" /> Add
        </Button>
      </div>

      {preview?.fileUrl && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-foreground/60 p-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="max-w-lg rounded-xl border bg-card p-3 shadow-raised"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 flex items-center justify-between gap-2 text-sm font-semibold">
              <span>
                {preview.name} · {preview.fileName}
              </span>
              <Button type="button" size="sm" variant="outline" onClick={() => setPreview(null)}>
                Close
              </Button>
            </div>
            <img
              src={preview.fileUrl}
              alt={preview.name}
              className="max-h-[70vh] w-full rounded object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
