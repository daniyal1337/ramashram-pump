"use client";

import * as React from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FilePlus2,
  Pencil,
  Printer,
  RefreshCw,
  Save,
} from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import {
  buildBlankDailySheet,
  buildDailySheetFromStore,
  computeDailySheet,
  dailySheetToCsv,
  type DailySheetData,
} from "@/lib/domain/daily-sheet";
import { TODAY } from "@/data/mock";
import { addDays, formatINR } from "@/lib/format";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Card, NativeSelect, PageHeader, Pill, Stat } from "@/components/shared/kit";
import { DailySheetUpper } from "@/features/daily-sheet/DailySheetTables";
import { DailySheetLower } from "@/features/daily-sheet/DailySheetLower";

const STORAGE_KEY = "ramashram.dailySheets.v1";

/** Where the sheet on screen came from, shown next to the date picker. */
type SheetSource = "live" | "saved" | "blank";

const SOURCE_LABEL: Record<SheetSource, { text: string; tone: "success" | "accent" | "muted" }> = {
  live: { text: "Live station data", tone: "success" },
  saved: { text: "Saved sheet", tone: "accent" },
  blank: { text: "No saved sheet for this date", tone: "muted" },
};

function readSavedSheets(): DailySheetData[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as DailySheetData[]) : [];
  } catch {
    return [];
  }
}

function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([`\uFEFF${csv}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function DailySheetView() {
  const s = useApp();
  const [sheet, setSheet] = React.useState<DailySheetData>(() =>
    buildDailySheetFromStore(s, roleName(s.role)),
  );
  const [saved, setSaved] = React.useState(readSavedSheets);
  const [previewOnly, setPreviewOnly] = React.useState(false);
  const [source, setSource] = React.useState<SheetSource>("live");
  // Snapshot of the sheet as last opened or saved, to warn before discarding edits.
  const baseline = React.useRef(JSON.stringify(sheet));

  const calc = React.useMemo(() => computeDailySheet(sheet), [sheet]);

  const showSheet = (next: DailySheetData, from: SheetSource) => {
    setSheet(next);
    setSource(from);
    baseline.current = JSON.stringify(next);
  };

  const syncLive = () => {
    showSheet(buildDailySheetFromStore(s, sheet.name || roleName(s.role)), "live");
    toast.success("Daily sheet synced with today's live station data");
  };

  const resetBlank = () => {
    setSheet(buildBlankDailySheet(sheet.date, sheet.name));
    setSource("blank");
    toast.success("Cleared to blank daily sheet");
  };

  /** Show the sheet for a date: its saved copy, today's live data, or a blank sheet. */
  const openDate = (date: string) => {
    if (!date || date === sheet.date) return;
    if (
      JSON.stringify(sheet) !== baseline.current &&
      !window.confirm(`You have unsaved changes on the ${sheet.date} sheet. Discard them?`)
    ) {
      return;
    }
    const found = saved.find((x) => x.date === date);
    if (found) {
      showSheet(structuredClone(found), "saved");
      toast.success(`Loaded saved daily sheet for ${date}`);
    } else if (date === TODAY) {
      showSheet(buildDailySheetFromStore(s, sheet.name || roleName(s.role)), "live");
      toast.success("Showing today's live station data");
    } else {
      showSheet(buildBlankDailySheet(date, sheet.name), "blank");
      toast.info(`No sheet was saved for ${date}. Showing a blank sheet.`);
    }
  };

  const saveSheet = () => {
    const record: DailySheetData = { ...sheet, id: `ds-${sheet.date}` };
    const next = [record, ...saved.filter((x) => x.date !== record.date)];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      toast.error("Could not save. This browser's storage is full or blocked.");
      return;
    }
    setSaved(next);
    setSource("saved");
    baseline.current = JSON.stringify(sheet);
    toast.success(`Daily sheet saved for ${sheet.date}`);
  };

  const exportCsv = () => {
    downloadCsv(`ramashram-daily-sheet-${sheet.date}.csv`, dailySheetToCsv(sheet));
    toast.success("Daily sheet CSV exported");
  };

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <PageHeader
          title="Daily Sheet"
          subtitle="Ramashram Service Station register · live auto-calculation & landscape A4 print"
          actions={
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={syncLive}>
                <RefreshCw className="size-4" /> Sync Live Data
              </Button>
              <Button variant="outline" size="sm" onClick={resetBlank}>
                <FilePlus2 className="size-4" /> Blank Sheet
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPreviewOnly((p) => !p)}>
                {previewOnly ? <Pencil className="size-4" /> : <Eye className="size-4" />}
                {previewOnly ? "Edit Cells" : "Print Preview"}
              </Button>
              <Button size="sm" onClick={saveSheet}>
                <Save className="size-4" /> Save Sheet
              </Button>
            </div>
          }
        />

        <Card className="flex flex-wrap items-center justify-between gap-3 p-3">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarDays className="size-4 text-muted-foreground" aria-hidden />
            <span className="text-sm font-medium">View date</span>
            <Button
              variant="outline"
              size="sm"
              aria-label="Previous day"
              onClick={() => openDate(addDays(sheet.date, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <input
              type="date"
              aria-label="Choose a date to view"
              value={sheet.date}
              max={TODAY}
              onChange={(e) => openDate(e.target.value)}
              className="h-8 rounded-lg border border-input bg-card px-2 text-sm shadow-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20"
            />
            <Button
              variant="outline"
              size="sm"
              aria-label="Next day"
              disabled={sheet.date >= TODAY}
              onClick={() => openDate(addDays(sheet.date, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
            {sheet.date !== TODAY && (
              <Button variant="outline" size="sm" onClick={() => openDate(TODAY)}>
                Today
              </Button>
            )}
            <Pill tone={SOURCE_LABEL[source].tone} dot>
              {SOURCE_LABEL[source].text}
            </Pill>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={exportCsv}>
              <Download className="size-4" /> Download CSV
            </Button>
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="size-4" /> Download PDF / Print
            </Button>
          </div>
        </Card>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="MS + XP95 Net"
            value={`${calc.msPlusXp95.toFixed(2)} L`}
            sub={`HSD ${calc.hsdNet.toFixed(2)} L · CNG ${calc.cngNet.toFixed(2)} Kg`}
            tone="primary"
          />
          <Stat
            label="Gross Total"
            value={formatINR(calc.grossTotal, { decimals: true })}
            sub={`Lubes ${formatINR(calc.lubesTotal)}`}
            tone="accent"
          />
          <Stat
            label="Digital / Card"
            value={formatINR(calc.creditCardAmount, { decimals: true })}
            sub={`Credit ${formatINR(sheet.particulars.creditSales)}`}
            tone="success"
          />
          <Stat
            label="Bal. Next S.M"
            value={formatINR(calc.balNextSm, { decimals: true })}
            sub={`Cash deposit ${formatINR(sheet.particulars.cashDeposit)}`}
            tone={calc.balNextSm < 0 ? "danger" : "warning"}
          />
        </div>

        <Card className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs">
          <label className="flex items-center gap-2 text-muted-foreground">
            <Switch
              checked={sheet.particulars.linkDigitalToCard}
              onCheckedChange={(v) =>
                setSheet((p) => ({ ...p, particulars: { ...p.particulars, linkDigitalToCard: v } }))
              }
            />
            <span>Auto-link PAYTM / Card / AGS / Pinelabs total into Credit Card row</span>
          </label>
          {saved.length > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Saved sheets:</span>
              <NativeSelect
                className="h-8 w-44 text-xs"
                value=""
                onChange={(e) => openDate(e.target.value)}
              >
                <option value="">Load saved date…</option>
                {saved.map((x) => (
                  <option key={x.date} value={x.date}>
                    {x.date} {x.name ? `· ${x.name}` : ""}
                  </option>
                ))}
              </NativeSelect>
            </div>
          )}
        </Card>
      </div>

      <div className="overflow-x-auto pb-2">
        <article className="print-sheet-landscape mx-auto min-w-[1080px] max-w-[1200px] rounded-lg border bg-paper p-3 text-paper-foreground shadow-card">
          <DailySheetUpper sheet={sheet} calc={calc} readOnly={previewOnly} onUpdate={setSheet} />
          <DailySheetLower sheet={sheet} calc={calc} readOnly={previewOnly} onUpdate={setSheet} />
        </article>
      </div>
    </div>
  );
}
