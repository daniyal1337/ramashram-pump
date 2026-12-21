import { DigitalPaymentsView } from "@/features/digital/DigitalPaymentsView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Digital Payments",
  "Daily, weekly and monthly digital payments by Paytm, Xtra Power, ICICI Pinelabs and miscellaneous.",
);

export default function DigitalPaymentsPage() {
  return <DigitalPaymentsView />;
}
