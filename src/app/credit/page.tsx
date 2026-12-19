import { CreditView } from "@/features/credit/CreditView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Credit & Udhar Register",
  "Track customer credit limits, vehicle-wise fuel sales, payments and outstanding balances.",
);

export default function CreditPage() {
  return <CreditView />;
}
