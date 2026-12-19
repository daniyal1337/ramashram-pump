import { UploadView } from "@/features/upload/UploadView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Upload Data",
  "Upload register scans, spreadsheets, invoices and CSV files for review and import tracking.",
);

export default function UploadPage() {
  return <UploadView />;
}
