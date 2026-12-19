"use client";

import { useState } from "react";
import { Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import type { Attachment } from "@/data/types";
import { readAttachment } from "@/lib/files";

/** Link that downloads an attached file. */
export function AttachmentLink({ file }: { file: Attachment }) {
  return (
    <a
      href={file.url}
      download={file.name}
      title={`Download ${file.name}`}
      className="inline-flex max-w-44 items-center gap-1 text-xs font-medium text-accent hover:underline"
    >
      <Paperclip className="size-3 shrink-0" />
      <span className="truncate">{file.name}</span>
    </a>
  );
}

/** File picker that reads the chosen photo or PDF into an attachment. */
export function FileAttachment({
  label,
  value,
  onChange,
}: {
  label: string;
  value: Attachment | null;
  onChange: (file: Attachment | null) => void;
}) {
  const [busy, setBusy] = useState(false);

  const pick = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      onChange(await readAttachment(file));
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Unable to attach file.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex items-center gap-2">
      <label className="relative flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg border border-dashed border-input bg-muted/40 px-3 py-2.5 text-sm focus-within:ring-1 focus-within:ring-ring hover:bg-muted">
        <input
          type="file"
          aria-label={label}
          accept=".pdf,.jpg,.jpeg,.png,.webp"
          className="sr-only"
          disabled={busy}
          onChange={(e) => {
            void pick(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <span className="grid size-8 shrink-0 place-items-center rounded-md bg-card text-muted-foreground shadow-sm">
          📎
        </span>
        <span className="min-w-0 flex-1 truncate text-muted-foreground">
          {busy ? "Reading file…" : (value?.name ?? label)}
        </span>
        {value && <span className="text-xs font-medium text-success">Attached</span>}
      </label>
      {value && (
        <button
          type="button"
          aria-label="Remove attachment"
          className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-muted"
          onClick={() => onChange(null)}
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}
