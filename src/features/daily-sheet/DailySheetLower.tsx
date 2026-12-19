"use client";

import {
  computeDailySheet,
  splitRsPaise,
  type DailySheetData,
  type LubeRow,
} from "@/lib/domain/daily-sheet";
import { NumCell } from "@/features/daily-sheet/DailySheetTables";

const fmt = (n: number, dec = 2) => (n === 0 ? "0" : n.toFixed(dec));

function LubeTable({
  rows,
  calcs,
  readOnly,
  showGrandTotal,
  grandTotal,
  onRowChange,
}: {
  rows: LubeRow[];
  calcs: { qty: number; total: number }[];
  readOnly: boolean;
  showGrandTotal?: boolean;
  grandTotal?: number;
  onRowChange: (idx: number, patch: Partial<LubeRow>) => void;
}) {
  return (
    <table className="ds-table">
      <thead>
        <tr>
          <th className="text-left">PRODUCTS</th>
          <th className="w-12">Opening</th>
          <th className="w-12">Closing</th>
          <th className="w-12">Total Sale</th>
          <th className="w-12">Rate</th>
          <th className="w-14">TOTAL</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const c = calcs[i] ?? { qty: 0, total: 0 };
          return (
            <tr key={`${r.name}-${i}`}>
              <td className="whitespace-nowrap font-medium">{r.name}</td>
              <td>
                <NumCell
                  value={r.opening}
                  nullable
                  step="1"
                  readOnly={readOnly}
                  onChange={(v) => onRowChange(i, { opening: v })}
                />
              </td>
              <td>
                <NumCell
                  value={r.closing}
                  nullable
                  step="1"
                  readOnly={readOnly}
                  onChange={(v) => onRowChange(i, { closing: v })}
                />
              </td>
              <td className="num text-right">{c.qty > 0 ? c.qty : ""}</td>
              <td>
                <NumCell
                  value={r.rate}
                  step="1"
                  readOnly={readOnly}
                  onChange={(v) => onRowChange(i, { rate: v ?? 0 })}
                />
              </td>
              <td className="num text-right font-semibold">{c.total > 0 ? c.total : ""}</td>
            </tr>
          );
        })}
        {showGrandTotal && (
          <tr>
            <td colSpan={5} className="text-right font-bold">
              LUBES TOTAL
            </td>
            <td className="num text-right font-bold">{grandTotal ?? 0}</td>
          </tr>
        )}
      </tbody>
    </table>
  );
}

function AmountCells({ amount, bold }: { amount: number; bold?: boolean }) {
  const { rs, p } = splitRsPaise(amount);
  const cls = bold ? "font-bold" : "";
  return (
    <>
      <td className={`num text-right ${cls}`}>{rs}</td>
      <td className={`num w-9 text-center ${cls}`}>{p}</td>
    </>
  );
}

export function DailySheetLower({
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
  const updateLube = (side: "lubesLeft" | "lubesRight", idx: number, patch: Partial<LubeRow>) =>
    onUpdate((p) => ({
      ...p,
      [side]: p[side].map((r, i) => (i === idx ? { ...r, ...patch } : r)),
    }));

  const updatePart = (patch: Partial<DailySheetData["particulars"]>) =>
    onUpdate((p) => ({ ...p, particulars: { ...p.particulars, ...patch } }));

  const editableRow = (
    label: string,
    value: number,
    onChange: (v: number) => void,
    extra?: React.ReactNode,
  ) => {
    const { rs, p } = splitRsPaise(value);
    return (
      <tr>
        <td className="font-medium">
          <div className="flex items-center justify-between gap-1">
            <span>{label}</span>
            {extra}
          </div>
        </td>
        {readOnly ? (
          <>
            <td className="num text-right">{rs}</td>
            <td className="num w-9 text-center">{p}</td>
          </>
        ) : (
          <>
            <td>
              <NumCell value={value} onChange={(v) => onChange(v ?? 0)} />
            </td>
            <td className="num w-9 text-center text-muted-foreground">{p}</td>
          </>
        )}
      </tr>
    );
  };

  return (
    <div className="mt-2 space-y-2">
      {/* Lower 3-column grid: Lubes Left | Lubes Right | Sales Particulars + Testing Summary */}
      <div className="grid grid-cols-[1fr_1fr_310px] gap-2 items-start">
        <LubeTable
          rows={sheet.lubesLeft}
          calcs={calc.lubesLeftCalc}
          readOnly={readOnly}
          onRowChange={(i, patch) => updateLube("lubesLeft", i, patch)}
        />
        <LubeTable
          rows={sheet.lubesRight}
          calcs={calc.lubesRightCalc}
          readOnly={readOnly}
          showGrandTotal
          grandTotal={calc.lubesTotal}
          onRowChange={(i, patch) => updateLube("lubesRight", i, patch)}
        />

        <div className="space-y-2">
          <table className="ds-table">
            <thead>
              <tr>
                <th>SALES PARTICULARS</th>
                <th className="w-24">Rs.</th>
                <th className="w-9">P.</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>
                  <b>MS</b> <span className="num ml-1">{fmt(calc.msNet)}</span>
                </td>
                <AmountCells amount={calc.msAmount} />
              </tr>
              <tr>
                <td>
                  <b>XP - 95</b> <span className="num ml-1">{fmt(calc.xp95Net)}</span>
                </td>
                <AmountCells amount={calc.xp95Amount} />
              </tr>
              <tr>
                <td>
                  <b>HSD</b> <span className="num ml-1">{fmt(calc.hsdNet)}</span>
                </td>
                <AmountCells amount={calc.hsdAmount} />
              </tr>
              <tr>
                <td>
                  <b>CNG</b> <span className="num ml-1">{fmt(calc.cngNet)}</span>
                </td>
                <AmountCells amount={calc.cngAmount} />
              </tr>
              <tr>
                <td className="font-medium">Lubes</td>
                <AmountCells amount={calc.lubesTotal} />
              </tr>
              {editableRow("P.U.C.", sheet.particulars.puc, (v) => updatePart({ puc: v }))}
              {editableRow("Last Balance", sheet.particulars.lastBalance, (v) =>
                updatePart({ lastBalance: v }),
              )}
              {editableRow(
                "Customers Deposit / Tyre",
                sheet.particulars.customerDeposit,
                (v) => updatePart({ customerDeposit: v }),
                !readOnly && (
                  <input
                    type="text"
                    value={sheet.particulars.customerDepositNote}
                    placeholder="Note"
                    onChange={(e) => updatePart({ customerDepositNote: e.target.value })}
                    className="ds-input w-16 text-left text-[9px]"
                  />
                ),
              )}
              <tr>
                <th className="text-left">Total</th>
                <AmountCells amount={calc.grossTotal} bold />
              </tr>
              {editableRow("Credit Sales", sheet.particulars.creditSales, (v) =>
                updatePart({ creditSales: v }),
              )}
              {sheet.particulars.linkDigitalToCard ? (
                <tr>
                  <td className="font-medium">
                    Credit Card{" "}
                    <span className="text-[9px] text-muted-foreground">(from digital)</span>
                  </td>
                  <AmountCells amount={calc.creditCardAmount} />
                </tr>
              ) : (
                editableRow("Credit Card", sheet.particulars.creditCard, (v) =>
                  updatePart({ creditCard: v }),
                )
              )}
              {editableRow("Expenses", sheet.particulars.expenses, (v) =>
                updatePart({ expenses: v }),
              )}
              {editableRow("Cash Deposit", sheet.particulars.cashDeposit, (v) =>
                updatePart({ cashDeposit: v }),
              )}
              <tr>
                <th className="text-left">Bal. Next S.M</th>
                <AmountCells amount={calc.balNextSm} bold />
              </tr>
            </tbody>
          </table>

          <table className="ds-table">
            <thead>
              <tr>
                <th colSpan={3}>TESTING SUMMARY</th>
              </tr>
              <tr>
                <th>MS</th>
                <th>XP95</th>
                <th>HSD</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="num py-1 text-center font-bold">{sheet.testing.ms}</td>
                <td className="num py-1 text-center font-bold">{sheet.testing.xp95}</td>
                <td className="num py-1 text-center font-bold">{sheet.testing.hsd}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom row: Supply Received (left) + Digital/Card Payments (right) */}
      <div className="grid grid-cols-[310px_1fr] gap-3 items-start">
        <table className="ds-table">
          <thead>
            <tr>
              <th className="w-16">PRODUCT</th>
              <th colSpan={3}>SUPPLY RECEIVED</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>MS</th>
              {(
                [
                  ["A-", "msA"],
                  ["B-", "msB"],
                  ["D-", "msD"],
                ] as const
              ).map(([tag, key]) => (
                <td key={key}>
                  <div className="flex items-center gap-0.5">
                    <span>{tag}</span>
                    <NumCell
                      value={sheet.supply[key]}
                      step="0.5"
                      readOnly={readOnly}
                      onChange={(v) =>
                        onUpdate((p) => ({ ...p, supply: { ...p.supply, [key]: v ?? 0 } }))
                      }
                    />
                    <span>KL</span>
                  </div>
                </td>
              ))}
            </tr>
            <tr>
              <th>XP-95</th>
              <td colSpan={3}>
                <div className="flex items-center gap-1">
                  <span>C-</span>
                  <NumCell
                    value={sheet.supply.xp95C}
                    step="0.5"
                    readOnly={readOnly}
                    onChange={(v) =>
                      onUpdate((p) => ({ ...p, supply: { ...p.supply, xp95C: v ?? 0 } }))
                    }
                  />
                  <span>KL</span>
                </div>
              </td>
            </tr>
            <tr>
              <th>HSD</th>
              <td colSpan={3}>
                <div className="flex items-center gap-1">
                  <NumCell
                    value={sheet.supply.hsd}
                    step="0.5"
                    readOnly={readOnly}
                    onChange={(v) =>
                      onUpdate((p) => ({ ...p, supply: { ...p.supply, hsd: v ?? 0 } }))
                    }
                  />
                  <span>KL</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>

        <table className="ds-table">
          <thead>
            <tr>
              <th>PAYTM</th>
              <th>PAYTM CARD</th>
              <th>AGS</th>
              <th>PINELABS</th>
              <th>XtraPower</th>
              <th>OTHER</th>
              <th>TOTAL</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              {(["paytm", "paytmCard", "ags", "pinelabs", "xtraPower", "other"] as const).map(
                (key) => (
                  <td key={key}>
                    <NumCell
                      value={sheet.digital[key]}
                      readOnly={readOnly}
                      onChange={(v) =>
                        onUpdate((p) => ({ ...p, digital: { ...p.digital, [key]: v ?? 0 } }))
                      }
                    />
                  </td>
                ),
              )}
              <td className="num text-right font-bold">{fmt(calc.digitalTotal)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
