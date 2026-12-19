import { StockView } from "@/features/stock/StockView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Stock & Underground Tanks",
  "Monitor all 5 underground fuel tanks, dip readings, tanker receipts and refill recommendations.",
);

export default function StockPage() {
  return <StockView />;
}
