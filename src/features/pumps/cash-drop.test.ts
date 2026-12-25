import { beforeEach, describe, expect, it } from "vitest";
import { useApp } from "@/store/app-store";
import { rupeesInWords } from "@/lib/print-slip";

describe("cash drop receipts", () => {
  beforeEach(() => useApp.getState().reset());

  it("gives every drop a unique, increasing receipt number per day", () => {
    const base = {
      caId: "ca1",
      shift: 1 as const,
      amount: 2000,
      cashier: "Owner",
      type: "Cash" as const,
      remarks: "",
      status: "confirmed" as const,
    };
    const a = useApp.getState().addCashDrop({ ...base, time: "2030-01-05T10:00" });
    const b = useApp.getState().addCashDrop({ ...base, time: "2030-01-05T11:00" });
    const c = useApp.getState().addCashDrop({ ...base, time: "2030-01-06T09:00" });
    expect(a.dropNo).toBe("CD-300105-001");
    expect(b.dropNo).toBe("CD-300105-002");
    expect(c.dropNo).toBe("CD-300106-001");
    const all = useApp.getState().deposits.map((d) => d.dropNo).filter(Boolean);
    expect(new Set(all).size).toBe(all.length);
  });

  it("writes amounts in Indian words", () => {
    expect(rupeesInWords(125050)).toBe("Rupees One Lakh Twenty Five Thousand Fifty Only");
    expect(rupeesInWords(2000.5)).toBe("Rupees Two Thousand and Fifty Paise Only");
  });
});
