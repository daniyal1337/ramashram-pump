"use client";

import * as React from "react";
import {
  CheckCircle2,
  FileSpreadsheet,
  FileText,
  ImageIcon,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { formatDate, formatTime, istNow } from "@/lib/format";
import {
  Card,
  CardHead,
  DataTable,
  Field,
  NativeSelect,
  PageHeader,
  Pill,
  Stat,
} from "@/components/shared/kit";
import { AttachmentLink } from "@/components/shared/FileAttachment";
import { Button } from "@/components/ui/button";
import { parseMeterCsv, readAttachment } from "@/lib/files";
import type { Attachment, MeterRow, UploadRecord } from "@/data/types";

export function UploadView() {
  const s = useApp();
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [category, setCategory] = React.useState("Daily register");
  const [dragging, setDragging] = React.useState(false);
  const receive = async (file: File | undefined) => {
    if (!file) return;
    let attachment: Attachment;
    try {
      attachment = await readAttachment(file);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to read file.");
      return;
    }
    const ext = file.name.split(".").pop()?.toLowerCase();
    const kind: UploadRecord["kind"] =
      ext === "csv"
        ? "CSV"
        : ext === "pdf"
          ? "PDF"
          : ["xls", "xlsx"].includes(ext ?? "")
            ? "Excel"
            : "Image";
    let meterRows: MeterRow[] | undefined;
    let error: string | null = null;
    if (kind === "CSV" && category === "Meter readings") {
      try {
        meterRows = parseMeterCsv(await file.text());
      } catch (e) {
        error = e instanceof Error ? e.message : "Unable to read meter readings.";
      }
    }
    s.addUpload({
      fileName: file.name,
      sizeKb: Math.max(1, Math.round(file.size / 1024)),
      kind,
      category,
      date: TODAY,
      uploadedBy: roleName(s.role),
      uploadedAt: istNow().iso,
      status: error ? "failed" : "review",
      rows: meterRows?.length ?? (kind === "Image" || kind === "PDF" ? 1 : 0),
      error,
      attachment,
      ...(meterRows ? { meterRows } : {}),
    });
    if (error) toast.error(error);
    else toast.success(`${file.name} uploaded for review`);
  };
  const approve = (u: UploadRecord) => {
    if (u.meterRows) {
      const result = s.importReadings(u.meterRows);
      if (!result.ok) {
        s.updateUpload(u.id, { status: "failed", error: result.error });
        toast.error(result.error);
        return;
      }
    }
    s.updateUpload(u.id, { status: "imported", error: null });
    toast.success(
      u.meterRows
        ? `Closing readings added to Day Sales: ${u.meterRows.length}`
        : "File marked as imported",
    );
  };
  const reject = (u: UploadRecord) => {
    s.updateUpload(u.id, { status: "failed", error: "Rejected during manual review." });
    toast.error("File marked as failed");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Upload Data"
        subtitle="Bring register scans, meter sheets, invoices and ledgers into the review queue"
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Files Uploaded" value={s.uploads.length} icon={UploadCloud} tone="primary" />
        <Stat
          label="Imported"
          value={s.uploads.filter((u) => u.status === "imported").length}
          icon={CheckCircle2}
          tone="success"
        />
        <Stat
          label="Needs Review"
          value={s.uploads.filter((u) => u.status === "review").length}
          tone="warning"
        />
        <Stat
          label="Failed"
          value={s.uploads.filter((u) => u.status === "failed").length}
          icon={XCircle}
          tone="danger"
        />
      </div>
      <Card className="p-4 md:p-6">
        <div className="mb-4 max-w-xs">
          <Field label="Document Category">
            <NativeSelect value={category} onChange={(e) => setCategory(e.target.value)}>
              <option>Daily register</option>
              <option>Meter readings</option>
              <option>Credit ledger</option>
              <option>Fuel invoice</option>
              <option>Employee documents</option>
              <option>Other</option>
            </NativeSelect>
          </Field>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void receive(e.dataTransfer.files[0]);
          }}
          className={`flex min-h-52 w-full flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 text-center transition-colors ${dragging ? "border-accent bg-accent-soft" : "hover:bg-muted/50"}`}
        >
          <UploadCloud className="size-10 text-accent" />
          <span className="mt-3 text-sm font-semibold">Drop a file here, or click to browse</span>
          <span className="mt-1 text-xs text-muted-foreground">
            {category === "Meter readings"
              ? "CSV columns: nozzle,shift,closing (example: P1-N1,2,1023450.5)"
              : "Excel, CSV, PDF, JPG, PNG or WEBP · up to 5 MB"}
          </span>
          <span className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground">
            Choose File
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          className="hidden"
          accept=".csv,.xls,.xlsx,.pdf,.jpg,.jpeg,.png,.webp"
          onChange={(e) => {
            void receive(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
      </Card>
      <Card>
        <CardHead
          title="Upload History & Review"
          subtitle="Review rows before marking a file imported"
        />
        <DataTable
          rows={s.uploads}
          rowKey={(u) => u.id}
          cols={[
            {
              key: "file",
              head: "File",
              cell: (u) => (
                <div className="flex items-center gap-2">
                  {u.kind === "Image" ? (
                    <ImageIcon className="size-4 text-accent" />
                  ) : u.kind === "Excel" || u.kind === "CSV" ? (
                    <FileSpreadsheet className="size-4 text-success" />
                  ) : (
                    <FileText className="size-4 text-danger" />
                  )}
                  <div>
                    <div className="font-medium">{u.fileName}</div>
                    <div className="text-xs text-muted-foreground">
                      {u.kind} · {u.sizeKb.toLocaleString("en-IN")} KB · {u.category}
                    </div>
                    {u.attachment && <AttachmentLink file={u.attachment} />}
                  </div>
                </div>
              ),
            },
            {
              key: "date",
              head: "Uploaded",
              cell: (u) => `${formatDate(u.uploadedAt)} · ${formatTime(u.uploadedAt)}`,
            },
            { key: "by", head: "By", cell: (u) => u.uploadedBy },
            { key: "rows", head: "Rows", align: "right", cell: (u) => u.rows },
            {
              key: "status",
              head: "Status",
              cell: (u) => (
                <div>
                  <Pill
                    tone={
                      u.status === "imported"
                        ? "success"
                        : u.status === "failed"
                          ? "danger"
                          : "warning"
                    }
                  >
                    {u.status}
                  </Pill>
                  {u.error && (
                    <div className="mt-1 max-w-64 whitespace-normal text-xs text-danger">
                      {u.error}
                    </div>
                  )}
                </div>
              ),
            },
            {
              key: "action",
              head: "Review",
              align: "right",
              cell: (u) =>
                u.status === "review" ? (
                  <div className="flex justify-end gap-1">
                    <Button size="sm" onClick={() => approve(u)}>
                      Approve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => reject(u)}>
                      Reject
                    </Button>
                  </div>
                ) : (
                  "—"
                ),
            },
          ]}
          mobile={(u) => (
            <div>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-semibold">{u.fileName}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {u.category} · {u.sizeKb} KB
                  </div>
                  {u.attachment && <AttachmentLink file={u.attachment} />}
                </div>
                <Pill
                  tone={
                    u.status === "imported"
                      ? "success"
                      : u.status === "failed"
                        ? "danger"
                        : "warning"
                  }
                >
                  {u.status}
                </Pill>
              </div>
              {u.error && <p className="mt-2 text-xs text-danger">{u.error}</p>}
              {u.status === "review" && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <Button size="sm" onClick={() => approve(u)}>
                    Approve
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => reject(u)}>
                    Reject
                  </Button>
                </div>
              )}
            </div>
          )}
        />
      </Card>
    </div>
  );
}
