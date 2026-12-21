"use client";

import * as React from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useIsMobile } from "@/hooks/use-mobile";
import { cn } from "@/lib/utils";

/** Bottom sheet on phones, side panel on desktop. Used for every form. */
export function FormSheet({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: string;
  description?: string | undefined;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  const mobile = useIsMobile();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={mobile ? "bottom" : "right"}
        className={cn(
          "flex flex-col gap-0 p-0",
          mobile
            ? "max-h-[92dvh] rounded-t-2xl"
            : cn("w-full", wide ? "sm:max-w-2xl" : "sm:max-w-md"),
        )}
      >
        {mobile && <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-muted-foreground/30" />}
        <SheetHeader className="border-b px-5 py-4 text-left">
          <SheetTitle className="text-base">{title}</SheetTitle>
          {description && <SheetDescription className="text-xs">{description}</SheetDescription>}
        </SheetHeader>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && (
          <div className="safe-bottom flex gap-2 border-t bg-card px-5 py-3">{footer}</div>
        )}
      </SheetContent>
    </Sheet>
  );
}
