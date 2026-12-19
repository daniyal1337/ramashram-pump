"use client";

import { ErrorFallback, type ErrorFallbackProps } from "@/components/shared/ErrorFallback";
import "./globals.css";

/** Replaces the root layout when the app shell itself fails. */
export default function GlobalError(props: ErrorFallbackProps) {
  return (
    <html lang="en">
      <body>
        <ErrorFallback {...props} />
      </body>
    </html>
  );
}
