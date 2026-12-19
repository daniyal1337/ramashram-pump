"use client";

import { computeDailySheet, type DailySheetData, type MeterRow } from "@/lib/domain/daily-sheet";

const fmt = (n: number, dec = 2) => (n === 0 ? "0" : n.toFixed(dec));

export function NumCell({
  value,
  onChange,
  readOnly,
  nullable,
  step = "0.01",
  align = "right",
  placeholder = "",
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  readOnly?: boolean;
  nullable?: boolean;
  step?: string;
  align?: "left" | "center" | "right";
  placeholder?: string;
}) {
  const alignCls =
    align === "center" ? "text-center" : align === "left" ? "text-left" : "text-right";
  if (readOnly) {
    return (
      <span className={`num block ${alignCls}`}>
        {value == null || (nullable && value === 0) ? "" : value}
      </span>
    );
  }
  return (
    <input
      type="number"
      step={step}
      value={value == null ? "" : value}
      placeholder={placeholder}
      onChange={(e) => {
        const raw = e.target.value;
        if (raw === "") onChange(nullable ? null : 0);
        else {
          const parsed = Number(raw);
          if (Number.isFinite(parsed)) onChange(parsed);
        }
      }}
      className={`ds-input ${alignCls}`}
    />
  );
}

function formatSheetDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export function DailySheetUpper({
  sheet,
  calc,
  readOnly,
  onUpdate,
}: {
  sheet: DailySheetData;
  calc: ReturnType<typeof computeDailySheet>;
  readOnly: boolean;
  onUpdate: (fn: (prev: DailySheetData) => DailySheetData) => void;
}) {
  const updateMeter = (
    key: "ms" | "xp95" | "hsd" | "cng",
    idx: number,
    field: keyof MeterRow,
    val: number,
  ) =>
    onUpdate((p) => ({
      ...p,
      [key]: p[key].map((r, i) => (i === idx ? { ...r, [field]: val } : r)),
    }));

  return (
    <div className="space-y-2">
      <div className="text-center text-lg font-bold tracking-wide">
        ॐ RAMASHRAM SERVICE STATION ॐ
      </div>

      {/* Header metadata, rates, tank dips/stocks, and total sale summary */}
      <div className="grid grid-cols-[180px_130px_190px_165px_1fr] gap-2 items-start">
        <table className="ds-table">
          <tbody>
            <tr>
              <th className="w-14">DATE</th>
              <td>
                {readOnly ? (
                  <span className="num font-semibold">{formatSheetDate(sheet.date)}</span>
                ) : (
                  <input
                    type="date"
                    aria-label="Daily sheet date"
                    value={sheet.date}
                    onChange={(e) => onUpdate((p) => ({ ...p, date: e.target.value }))}
                    className="ds-input text-left"
                  />
                )}
              </td>
            </tr>
            <tr>
              <th>NAME</th>
              <td>
                {readOnly ? (
                  <span className="font-semibold">{sheet.name}</span>
                ) : (
                  <input
                    type="text"
                    aria-label="Manager name"
                    value={sheet.name}
                    placeholder="Manager / S.M."
                    onChange={(e) => onUpdate((p) => ({ ...p, name: e.target.value }))}
                    className="ds-input text-left"
                  />
                )}
              </td>
            </tr>
          </tbody>
        </table>

        <table className="ds-table">
          <thead>
            <tr>
              <th>PRODUCT</th>
              <th>RATE / Ltr</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["MS", "ms"],
                ["XP-95", "xp95"],
                ["HSD", "hsd"],
                ["CNG", "cng"],
              ] as const
            ).map(([label, key]) => (
              <tr key={key}>
                <th className="w-14">{label}</th>
                <td>
                  <NumCell
                    value={sheet.rates[key]}
                    readOnly={readOnly}
                    onChange={(v) =>
                      onUpdate((p) => ({ ...p, rates: { ...p.rates, [key]: v ?? 0 } }))
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="ds-table">
          <thead>
            <tr>
              <th>MS</th>
              <th>DIP</th>
              <th>STOCK</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["TANK - A", "tankA"],
                ["TANK - B", "tankB"],
                ["TANK - D", "tankD"],
              ] as const
            ).map(([label, key]) => (
              <tr key={key}>
                <th className="w-16">{label}</th>
                <td>
                  <NumCell
                    value={sheet.tanks[key].dip}
                    readOnly={readOnly}
                    step="0.1"
                    onChange={(v) =>
                      onUpdate((p) => ({
                        ...p,
                        tanks: { ...p.tanks, [key]: { ...p.tanks[key], dip: v ?? 0 } },
                      }))
                    }
                  />
                </td>
                <td>
                  <NumCell
                    value={sheet.tanks[key].stock}
                    readOnly={readOnly}
                    step="1"
                    onChange={(v) =>
                      onUpdate((p) => ({
                        ...p,
                        tanks: { ...p.tanks, [key]: { ...p.tanks[key], stock: v ?? 0 } },
                      }))
                    }
                  />
                </td>
              </tr>
            ))}
            <tr>
              <th>TOTAL</th>
              <td />
              <td className="num text-right font-bold">{calc.msStockTotal}</td>
            </tr>
          </tbody>
        </table>

        <table className="ds-table">
          <thead>
            <tr>
              <th>PRODUCT</th>
              <th>DIP</th>
              <th>STOCK</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ["XP - 95", "xp95"],
                ["HSD", "hsd"],
              ] as const
            ).map(([label, key]) => (
              <tr key={key}>
                <th className="w-14">{label}</th>
                <td>
                  <NumCell
                    value={sheet.tanks[key].dip}
                    readOnly={readOnly}
                    step="0.1"
                    onChange={(v) =>
                      onUpdate((p) => ({
                        ...p,
                        tanks: { ...p.tanks, [key]: { ...p.tanks[key], dip: v ?? 0 } },
                      }))
                    }
                  />
                </td>
                <td>
                  <NumCell
                    value={sheet.tanks[key].stock}
                    readOnly={readOnly}
                    step="1"
                    onChange={(v) =>
                      onUpdate((p) => ({
                        ...p,
                        tanks: { ...p.tanks, [key]: { ...p.tanks[key], stock: v ?? 0 } },
                      }))
                    }
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <table className="ds-table">
          <thead>
            <tr>
              <th>PRODUCT</th>
              <th colSpan={2}>TOTAL SALE</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>MS + XP-95</th>
              <td className="num text-right font-semibold">{fmt(calc.msPlusXp95)}</td>
              <td className="w-8 text-center">Ltr</td>
            </tr>
            <tr>
              <th>HSD</th>
              <td className="num text-right font-semibold">{fmt(calc.hsdNet)}</td>
              <td className="text-center">Ltr</td>
            </tr>
            <tr>
              <th>CNG</th>
              <td className="num text-right font-semibold">{fmt(calc.cngNet)}</td>
              <td className="text-center">Kg</td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* MS-1 to MS-16 meter readings + MS Summary */}
      <table className="ds-table">
        <thead>
          <tr>
            <th className="w-16">PRODUCT</th>
            {sheet.ms.map((r) => (
              <th key={r.label}>{r.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th>Closing</th>
            {sheet.ms.map((r, i) => (
              <td key={r.label}>
                <NumCell
                  value={r.closing}
                  readOnly={readOnly}
                  onChange={(v) => updateMeter("ms", i, "closing", v ?? 0)}
                />
              </td>
            ))}
          </tr>
          <tr>
            <th>Opening</th>
            {sheet.ms.map((r, i) => (
              <td key={r.label}>
                <NumCell
                  value={r.opening}
                  readOnly={readOnly}
                  onChange={(v) => updateMeter("ms", i, "opening", v ?? 0)}
                />
              </td>
            ))}
          </tr>
          <tr>
            <th>Difference</th>
            {calc.msDiffs.map((d, i) => (
              <td
                key={sheet.ms[i]?.label ?? i}
                className={`num text-right font-semibold ${d < 0 ? "text-danger" : ""}`}
              >
                {fmt(d)}
              </td>
            ))}
          </tr>
          <tr>
            <td colSpan={7} className="!border-0" />
            <th colSpan={2}>MS SUMMARY</th>
            <th>TOTAL SALE</th>
            <td colSpan={2} className="num text-right font-bold">
              {fmt(calc.msGross)}
            </td>
            <th>TESTING</th>
            <td>
              <NumCell
                value={sheet.testing.ms}
                readOnly={readOnly}
                onChange={(v) => onUpdate((p) => ({ ...p, testing: { ...p.testing, ms: v ?? 0 } }))}
              />
            </td>
            <th>SALE</th>
            <td colSpan={2} className="num text-right font-bold">
              {fmt(calc.msNet)}
            </td>
          </tr>
        </tbody>
      </table>

      {/* XP95-1..4 and HSD-1..4 side by side */}
      <div className="grid grid-cols-2 gap-3">
        {(
          [
            {
              key: "xp95",
              title: "XP95 SUMMARY",
              gross: calc.xp95Gross,
              net: calc.xp95Net,
              diffs: calc.xp95Diffs,
            },
            {
              key: "hsd",
              title: "HSD SUMMARY",
              gross: calc.hsdGross,
              net: calc.hsdNet,
              diffs: calc.hsdDiffs,
            },
          ] as const
        ).map((sec) => (
          <table key={sec.key} className="ds-table">
            <thead>
              <tr>
                <th className="w-16">PRODUCT</th>
                {sheet[sec.key].map((r) => (
                  <th key={r.label}>{r.label}</th>
                ))}
                <th colSpan={2}>{sec.title}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th>Closing</th>
                {sheet[sec.key].map((r, i) => (
                  <td key={r.label}>
                    <NumCell
                      value={r.closing}
                      readOnly={readOnly}
                      onChange={(v) => updateMeter(sec.key, i, "closing", v ?? 0)}
                    />
                  </td>
                ))}
                <th className="w-20">TOTAL SALE</th>
                <td className="num w-20 text-right font-bold">{fmt(sec.gross)}</td>
              </tr>
              <tr>
                <th>Opening</th>
                {sheet[sec.key].map((r, i) => (
                  <td key={r.label}>
                    <NumCell
                      value={r.opening}
                      readOnly={readOnly}
                      onChange={(v) => updateMeter(sec.key, i, "opening", v ?? 0)}
                    />
                  </td>
                ))}
                <th>TESTING</th>
                <td>
                  <NumCell
                    value={sheet.testing[sec.key]}
                    readOnly={readOnly}
                    onChange={(v) =>
                      onUpdate((p) => ({ ...p, testing: { ...p.testing, [sec.key]: v ?? 0 } }))
                    }
                  />
                </td>
              </tr>
              <tr>
                <th>Difference</th>
                {sec.diffs.map((d, i) => (
                  <td
                    key={sheet[sec.key][i]?.label ?? i}
                    className={`num text-right font-semibold ${d < 0 ? "text-danger" : ""}`}
                  >
                    {fmt(d)}
                  </td>
                ))}
                <th>SALE</th>
                <td className="num text-right font-bold">{fmt(sec.net)}</td>
              </tr>
            </tbody>
          </table>
        ))}
      </div>

      {/* CNG-1..8 + Bank / Signature box */}
      <div className="grid grid-cols-[1fr_290px] gap-3 items-start">
        <table className="ds-table">
          <thead>
            <tr>
              <th className="w-16">PRODUCT</th>
              {sheet.cng.map((r) => (
                <th key={r.label}>{r.label}</th>
              ))}
              <th colSpan={2}>CNG SUMMARY</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Closing</th>
              {sheet.cng.map((r, i) => (
                <td key={r.label}>
                  <NumCell
                    value={r.closing}
                    readOnly={readOnly}
                    onChange={(v) => updateMeter("cng", i, "closing", v ?? 0)}
                  />
                </td>
              ))}
              <th className="w-20">TOTAL SALE</th>
              <td className="num w-20 text-right font-bold">{fmt(calc.cngGross)}</td>
            </tr>
            <tr>
              <th>Opening</th>
              {sheet.cng.map((r, i) => (
                <td key={r.label}>
                  <NumCell
                    value={r.opening}
                    readOnly={readOnly}
                    onChange={(v) => updateMeter("cng", i, "opening", v ?? 0)}
                  />
                </td>
              ))}
              <th>TESTING</th>
              <td>
                <NumCell
                  value={sheet.testing.cng}
                  readOnly={readOnly}
                  onChange={(v) =>
                    onUpdate((p) => ({ ...p, testing: { ...p.testing, cng: v ?? 0 } }))
                  }
                />
              </td>
            </tr>
            <tr>
              <th>Difference</th>
              {calc.cngDiffs.map((d, i) => (
                <td
                  key={sheet.cng[i]?.label ?? i}
                  className={`num text-right font-semibold ${d < 0 ? "text-danger" : ""}`}
                >
                  {fmt(d)}
                </td>
              ))}
              <th>SALE</th>
              <td className="num text-right font-bold">{fmt(calc.cngNet)}</td>
            </tr>
          </tbody>
        </table>

        <table className="ds-table">
          <thead>
            <tr>
              <th className="w-28">PARTICULAR</th>
              <th colSpan={2}>AMOUNT</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>BANK-I</th>
              <td colSpan={2}>
                <NumCell
                  value={sheet.bank.bank1}
                  readOnly={readOnly}
                  onChange={(v) => onUpdate((p) => ({ ...p, bank: { ...p.bank, bank1: v ?? 0 } }))}
                />
              </td>
            </tr>
            <tr>
              <th>BANK-II</th>
              <td colSpan={2}>
                <NumCell
                  value={sheet.bank.bank2}
                  readOnly={readOnly}
                  onChange={(v) => onUpdate((p) => ({ ...p, bank: { ...p.bank, bank2: v ?? 0 } }))}
                />
              </td>
            </tr>
            <tr>
              <th>BALANCE</th>
              <td colSpan={2}>
                <NumCell
                  value={sheet.bank.balance}
                  readOnly={readOnly}
                  onChange={(v) =>
                    onUpdate((p) => ({ ...p, bank: { ...p.bank, balance: v ?? 0 } }))
                  }
                />
              </td>
            </tr>
            <tr>
              <th>TOTAL AMOUNT</th>
              <td colSpan={2} className="num text-right font-bold">
                {fmt(calc.bankTotal)}
              </td>
            </tr>
            <tr>
              <th className="py-1.5">S.M.</th>
              <th className="py-1.5">MANAGER</th>
              <th className="py-1.5">PROP.</th>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
