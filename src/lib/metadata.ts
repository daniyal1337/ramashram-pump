import type { Metadata } from "next";

export const APP_NAME = "Ramashram Petrol Pump Manager";
export const APP_DESCRIPTION = "Complete Control. Every Tank. Every Pump. Every Transaction.";

function buildMetadata(title: string, description: string): Metadata {
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary" },
  };
}

export const rootMetadata = buildMetadata(APP_NAME, APP_DESCRIPTION);

export function pageMetadata(title: string, description: string): Metadata {
  return buildMetadata(`${title} · ${APP_NAME}`, description);
}
