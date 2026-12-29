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

  describe("closing a nozzle pair with no incoming CA", () => {
    const closePair = (extra: (nozzleId: string) => number) => {
      const s = useApp.getState();
      const a = s.assignments.find((x) => x.shift === 2)!;
      const pair = s.nozzles.filter((n) => n.pump === a.pump && n.side === a.side);
      const readings = pair.map((n) => {
        const opening = effectiveNozzleOpening(s, n.id, 2);
        return { nozzleId: n.id, opening, closing: opening + extra(n.id) };
      });
      const result = s.handoverCA({
        pump: a.pump,
        side: a.side,
        shift: 2,
        toCaId: null,
        time: "18:00",
        end: "22:00",
        readings,
      });
      return { a, readings, result };
    };

    it("takes final readings, frees the pair and opens the next shift from them", () => {
      const before = useApp.getState();
      useApp.setState({
        readings: before.readings.map((r) => (r.shift === 2 ? { ...r, closing: null } : r)),
      });
      const { a, readings, result } = closePair(() => 500);
      expect(result).toEqual({ ok: true });
      const after = useApp.getState();
      expect(after.handovers[0]).toMatchObject({ fromCaId: a.caId, toCaId: null });
      expect(
        after.assignments.some((x) => x.pump === a.pump && x.side === a.side && x.shift === 2),
      ).toBe(false);
      for (const r of readings) {
        expect(reading(r.nozzleId, 2).closing).toBe(r.closing);
        expect(reading(r.nozzleId, 3).opening).toBe(r.closing);
      }
    });

    it("refuses a reading below the shift closing already entered", () => {
      const before = useApp.getState();
      useApp.setState({
        readings: before.readings.map((r) =>
          r.shift === 2 ? { ...r, closing: r.opening + 900 } : r,
        ),
      });
      const { a, result } = closePair(() => 500);
      expect(result.ok).toBe(false);
      expect(useApp.getState().assignments.some((x) => x.id === a.id)).toBe(true);
    });
  });
});
