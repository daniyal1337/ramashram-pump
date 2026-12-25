import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "@/store/app-store";
import { tankToday } from "@/lib/domain/selectors";
import type { TankId } from "@/data/types";

describe("start of day", () => {
  beforeEach(() => useApp.getState().reset());

  it("requires prices before tank dips", () => {
    const s = useApp.getState();
    const dips = Object.fromEntries(s.tanks.map((t) => [t.id, 1000])) as Record<TankId, number>;
    expect(s.saveOpeningDips(dips, "Owner").ok).toBe(false);
  });

  it("confirms prices, then records dips with variation against book stock", () => {
    const s = useApp.getState();
    const before = { ...s.prices };
    expect(s.confirmDayPrices({ MS: 95.1, XP95: 103, HSD: 88 }, "Owner")).toEqual({ ok: true });
    let st = useApp.getState();
    expect(st.prices.MS).toBe(95.1);
    expect(st.dayStart.previousPrices).toEqual(before);
    expect(st.dayStart.pricesAt).not.toBeNull();

    const dips = Object.fromEntries(
      st.tanks.map((t) => [t.id, Math.round(tankToday(st, t.id).book) + 10]),
    ) as Record<TankId, number>;
    expect(st.saveOpeningDips(dips, "Owner")).toEqual({ ok: true });
    st = useApp.getState();
    expect(st.dayStart.dipsAt).not.toBeNull();
    expect(st.tanks.every((t) => t.dip === dips[t.id])).toBe(true);
    const ms1 = st.dayStart.dipVariation.ms1!;
    expect(ms1).toBeGreaterThan(9);
    expect(ms1).toBeLessThanOrEqual(10.5);
  });

  it("rejects an invalid price or a dip above capacity", () => {
    const s = useApp.getState();
    expect(s.confirmDayPrices({ MS: 0, XP95: 103, HSD: 88 }, "Owner").ok).toBe(false);
    s.confirmDayPrices({ MS: 95, XP95: 103, HSD: 88 }, "Owner");
    const dips = Object.fromEntries(
      useApp.getState().tanks.map((t) => [t.id, t.capacity + 1]),
    ) as Record<TankId, number>;
    expect(useApp.getState().saveOpeningDips(dips, "Owner").ok).toBe(false);
  });
});
