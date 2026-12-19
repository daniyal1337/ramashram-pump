import { beforeEach, describe, expect, it } from "vitest";
import { effectiveNozzleOpening } from "@/lib/domain/selectors";
import { useApp } from "@/store/app-store";

const reading = (nozzleId: string, shift: number) =>
  useApp.getState().readings.find((r) => r.nozzleId === nozzleId && r.shift === shift)!;

describe("station store", () => {
  beforeEach(() => useApp.getState().reset());

  it("refuses to close the day while work is outstanding", () => {
    const result = useApp.getState().closeDay("Owner");
    expect(result.ok).toBe(false);
    expect(useApp.getState().dayClose.closed).toBe(false);
  });

  it("closes the day once meters, deposits and cash are settled", () => {
    const s = useApp.getState();
    for (const shift of [1, 2, 3] as const)
      for (const n of s.nozzles) {
        const value = effectiveNozzleOpening(useApp.getState(), n.id, shift) + 100;
        expect(s.setClosing(n.id, shift, value)).toEqual({ ok: true });
        s.confirmReading(n.id, shift, true);
      }
    for (const d of s.deposits) s.confirmDeposit(d.id);
    s.setPhysicalCash(1000);
    expect(s.closeDay("Owner")).toEqual({ ok: true });
    expect(useApp.getState().dayClose.closed).toBe(true);
  });

  it("reports a closing reading below the opening and keeps the old value", () => {
    const before = reading("P1-N1", 1);
    const result = useApp.getState().setClosing("P1-N1", 1, before.opening - 1);
    expect(result.ok).toBe(false);
    expect(reading("P1-N1", 1)).toEqual(before);
  });

  it("imports meter rows in shift order", () => {
    const open = reading("P1-N1", 1).opening;
    const result = useApp.getState().importReadings([
      { nozzleId: "P1-N1", shift: 2, closing: open + 900 },
      { nozzleId: "P1-N1", shift: 1, closing: open + 800 },
    ]);
    expect(result).toEqual({ ok: true });
    expect(reading("P1-N1", 1).closing).toBe(open + 800);
    expect(reading("P1-N1", 2)).toMatchObject({ opening: open + 800, closing: open + 900 });
  });

  it("imports no meter rows when one is refused", () => {
    const before = useApp.getState().readings;
    const result = useApp.getState().importReadings([
      { nozzleId: "P1-N2", shift: 1, closing: reading("P1-N2", 1).opening + 800 },
      { nozzleId: "P1-N1", shift: 2, closing: 1 },
    ]);
    expect(result.ok).toBe(false);
    expect(useApp.getState().readings).toEqual(before);
  });

  it("carries a corrected closing into the next shift's opening", () => {
    const value = reading("P1-N1", 1).opening + 500;
    useApp.getState().correctReading("P1-N1", 1, "closing", value, "Digit misread");
    expect(reading("P1-N1", 1).closing).toBe(value);
    expect(reading("P1-N1", 2).opening).toBe(value);
    expect(useApp.getState().audit[0]?.newValue).toBe(value);
  });

  it("adds a cash customer payment to the drawer under the customer's name", () => {
    const customer = useApp.getState().customers[0]!;
    useApp.getState().addCreditTxn({
      customerId: customer.id,
      date: "2026-01-01",
      kind: "payment",
      amount: 500,
      method: "Cash",
    });
    expect(useApp.getState().drawer.at(-1)).toMatchObject({ type: "add", amount: 500 });
    expect(useApp.getState().drawer.at(-1)?.note).toContain(customer.name);
  });
});
