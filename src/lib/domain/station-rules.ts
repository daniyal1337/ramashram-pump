import type { AppData } from "@/store/app-store";
import type { ShiftId } from "@/data/types";

export function remainingTesting(
  s: AppData,
  caId: string,
  nozzleId: string,
  shift: ShiftId,
): number {
  const entered = s.testing
    .filter((t) => t.caId === caId && t.nozzleId === nozzleId && t.shift === shift)
    .reduce((sum, t) => sum + t.qty, 0);
  const allocated = s.handovers
    .filter((h) => h.fromCaId === caId && h.shift === shift)
    .flatMap((h) => h.readings)
    .filter((r) => r.nozzleId === nozzleId)
    .reduce((sum, r) => sum + (r.testing ?? 0), 0);
  return Math.max(0, entered - allocated);
}

export function closingError(s: AppData): string | null {
  const active = new Set(s.pumps.filter((p) => p.status === "active").map((p) => p.id));
  const nozzles = s.nozzles.filter((n) => active.has(n.pump));
  if (
    nozzles.some((n) =>
      [1, 2, 3].some(
        (shift) =>
          !s.readings.some(
            (r) =>
              r.nozzleId === n.id &&
              r.shift === shift &&
              r.closing != null &&
              r.closing >= r.opening &&
              r.confirmed,
          ),
      ),
    )
  )
    return "Confirm every active meter in all three shifts before closing the day.";
  if (s.deposits.some((d) => d.status === "pending"))
    return "Confirm pending CA deposits before closing the day.";
  if (s.physicalCash == null) return "Record the physical cash count before closing the day.";
  return null;
}
