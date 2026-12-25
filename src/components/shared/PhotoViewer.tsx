"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Download, X } from "lucide-react";
import type { Attachment } from "@/data/types";
import { Button } from "@/components/ui/button";

/** Full-screen photo view with caption and download. Closes on backdrop click or Esc. */
export function PhotoViewer({
  photo,
  caption,
  onClose,
}: {
  photo: Attachment | null;
  caption?: React.ReactNode;
  onClose: () => void;
}) {
  React.useEffect(() => {
    if (!photo) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [photo, onClose]);

  if (!photo) return null;
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="pointer-events-auto fixed inset-0 z-[100] grid place-items-center bg-black/80 p-4"
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
    >
      <div
        className="w-full max-w-3xl overflow-hidden rounded-xl bg-card shadow-raised"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2">
          <div className="min-w-0 truncate text-sm font-medium">{caption ?? photo.name}</div>
          <div className="flex shrink-0 items-center gap-1">
            <Button asChild size="sm" variant="ghost">
              <a
                href={photo.url}
                download={photo.name || "pump-photo.jpg"}
                aria-label="Download photo"
              >
                <Download className="size-4" />
              </a>
            </Button>
            <Button size="sm" variant="ghost" aria-label="Close" onClick={onClose}>
              <X className="size-4" />
            </Button>
          </div>
        </div>
        <img
          src={photo.url}
          alt={photo.name}
          className="max-h-[78vh] w-full bg-black object-contain"
        />
      </div>
    </div>,
    document.body,
  );
}
