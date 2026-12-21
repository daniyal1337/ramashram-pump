"use client";

import * as React from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  Plus,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import {
  caAccount,
  casToday,
  drawerDenominations,
  drawerSummary,
  employeeName,
} from "@/lib/domain/selectors";
import { DENOMINATIONS, denominationNoteCount, denominationTotal } from "@/lib/domain/calc";
import { TODAY } from "@/data/mock";
import { formatClock, formatINR, istNow } from "@/lib/format";
import type {
  Attachment,
  CashDenominations,
  CashDeposit,
  DrawerTxnType,
  ShiftId,
} from "@/data/types";
import {
  Card,
  CardHead,
  DataTable,
  Field,
  Input,
  KV,
  NativeSelect,
  PageHeader,
  Pill,
  Segmented,
  Stat,
  Textarea,
} from "@/components/shared/kit";
import {
  CashDenominationInput,
  DenominationBadges,
} from "@/components/shared/CashDenominationInput";
import { AttachmentLink, FileAttachment } from "@/components/shared/FileAttachment";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";

const TXN_LABEL: Record<DrawerTxnType, string> = {
  opening: "Opening Cash",
  "ca-cash": "CA Cash Received",
  add: "Cash Added",
  withdraw: "Cash Withdrawn",
  "bank-deposit": "Bank Deposit",
  expense: "Cash Expense",
  transfer: "Cash Transfer",
};

export function CashView() {
  const s = useApp();
  const [tab, setTab] = React.useState<"drawer" | "ca">(s.role === "ca" ? "ca" : "drawer");
  const [drawerSheet, setDrawerSheet] = React.useState<DrawerTxnType | null>(null);
  const [depOpen, setDepOpen] = React.useState(false);
  const [physInput, setPhysInput] = React.useState(
    s.physicalCash != null ? String(s.physicalCash) : "",
  );
  const [physDenoms, setPhysDenoms] = React.useState<CashDenominations>(
    s.physicalDenominations ?? {},
  );

  // Drawer form state
  const [dAmt, setDAmt] = React.useState("");
  const [dDenoms, setDDenoms] = React.useState<CashDenominations>({});
  const [dNote, setDNote] = React.useState("");

  // CA Deposit form state
  const cas = s.employees.filter((e) => e.role === "CA" && e.status !== "inactive");
  const [depCa, setDepCa] = React.useState(s.role === "ca" ? s.caSelfId : (cas[0]?.id ?? "ca1"));
  const [depShift, setDepShift] = React.useState<ShiftId>(s.currentShift);
  const [depAmt, setDepAmt] = React.useState("");
  const [depDenoms, setDepDenoms] = React.useState<CashDenominations>({});
  const [depCashier, setDepCashier] = React.useState("Harish Mehra");
  const [depType, setDepType] = React.useState<CashDeposit["type"]>("Cash");
  const [depRemarks, setDepRemarks] = React.useState("");
  const [depPhoto, setDepPhoto] = React.useState<Attachment | null>(null);

  const summary = drawerSummary(s);
  const drawerNotes = drawerDenominations(s);
  const pendingDeps = s.deposits.filter((d) => d.status === "pending");
  const caList = (s.role === "ca" ? [s.caSelfId] : casToday(s)).map((id) => caAccount(s, id));

  const handlePhysDenomChange = (next: CashDenominations) => {
    setPhysDenoms(next);
    const total = denominationTotal(next);
    setPhysInput(total > 0 ? String(total) : "");
  };

  const handleDrawerDenomChange = (next: CashDenominations) => {
    setDDenoms(next);
    const total = denominationTotal(next);
    if (total > 0) setDAmt(String(total));
    else setDAmt("");
  };

  const handleDepDenomChange = (next: CashDenominations) => {
    setDepDenoms(next);
    const total = denominationTotal(next);
    if (total > 0) setDepAmt(String(total));
    else setDepAmt("");
  };

  const closeDrawerSheet = () => {
    setDAmt("");
    setDDenoms({});
    setDNote("");
    setDrawerSheet(null);
  };

  const closeDepositSheet = () => {
    setDepAmt("");
    setDepDenoms({});
    setDepRemarks("");
    setDepPhoto(null);
    setDepOpen(false);
  };

  const saveDrawerTxn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!drawerSheet) return;
    const denomAmt = denominationTotal(dDenoms);
    const amt = denomAmt > 0 ? denomAmt : Number(dAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter a valid positive amount.");
      return;
    }
    const hasDenoms = denominationNoteCount(dDenoms) > 0;
    if (drawerSheet === "expense") {
      s.addExpense({
        date: TODAY,
        category: "Other expenses",
        description: dNote.trim() || "Petty cash expense",
        amount: amt,
        method: "Cash",
        paidBy: roleName(s.role),
        note: "",
        hasReceipt: false,
        ...(hasDenoms ? { denominations: dDenoms } : {}),
      });
    } else {
      s.addDrawerTxn({
        type: drawerSheet,
        amount: amt,
        note: dNote.trim() || TXN_LABEL[drawerSheet],
        by: roleName(s.role),
        ...(hasDenoms ? { denominations: dDenoms } : {}),
      });
    }
    toast.success(`${TXN_LABEL[drawerSheet]} · ${formatINR(amt)} recorded`);
    closeDrawerSheet();
  };

  const saveDeposit = (e: React.FormEvent) => {
    e.preventDefault();
    const isCash = depType !== "Bank Transfer";
    const denomAmt = isCash ? denominationTotal(depDenoms) : 0;
    const amt = denomAmt > 0 ? denomAmt : Number(depAmt);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Enter note counts or a positive deposit amount.");
      return;
    }
    const hasDenoms = isCash && denominationNoteCount(depDenoms) > 0;
    const autoConfirm = s.role === "owner" || s.role === "cashier";
    s.addDeposit({
      caId: depCa,
      shift: depShift,
      amount: amt,
      time: istNow().iso,
      cashier: depCashier,
      type: depType,
      remarks: depRemarks.trim(),
      status: autoConfirm ? "confirmed" : "pending",
      ...(hasDenoms ? { denominations: depDenoms } : {}),
      ...(depPhoto ? { attachment: depPhoto } : {}),
    });
    toast.success(
      `Cash deposit ${formatINR(amt)} ${autoConfirm ? "confirmed" : "submitted for cashier approval"}`,
    );
    closeDepositSheet();
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Cash & Deposits"
        subtitle="Owner/Cashier cash drawer and individual CA cash settlement accounts"
        actions={
          <Button onClick={() => setDepOpen(true)}>
            <Plus className="mr-1.5 size-4" /> Record CA Deposit
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat
          label="Expected Drawer Cash"
          value={formatINR(summary.expected)}
          sub={`Opening ${formatINR(summary.opening)}`}
          icon={Wallet}
          tone="primary"
        />
        <Stat
          label="CA Cash Received"
          value={formatINR(summary.caCash)}
          sub={`${s.deposits.filter((d) => d.status === "confirmed").length} confirmed`}
          icon={Banknote}
          tone="success"
        />
        <Stat
          label="Bank Deposits Today"
          value={formatINR(summary.bank)}
          sub={`Expenses ${formatINR(summary.expenses)}`}
          icon={Building2}
          tone="accent"
        />
        <Stat
          label="Pending Approvals"
          value={pendingDeps.length}
          sub={
            pendingDeps.length
              ? formatINR(pendingDeps.reduce((a, d) => a + d.amount, 0))
              : "All confirmed"
          }
          tone={pendingDeps.length ? "warning" : "success"}
        />
      </div>

      {s.role !== "ca" && (
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: "drawer", label: "Owner / Cashier Cash Drawer" },
            { value: "ca", label: "CA Cash Accounts & Deposits" },
          ]}
        />
      )}

      {tab === "drawer" && s.role !== "ca" && (
        <div className="space-y-4">
          {/* Quick Drawer Actions */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {(
              [
                ["add", "Add Cash", ArrowDownLeft],
                ["withdraw", "Withdraw Cash", ArrowUpRight],
                ["bank-deposit", "Bank Deposit", Building2],
                ["ca-cash", "Receive CA Cash", Banknote],
                ["expense", "Cash Expense", ArrowUpRight],
                ["transfer", "Transfer Cash", ArrowUpRight],
              ] as const
            ).map(([type, label, Icon]) => (
              <Button
                key={type}
                variant="outline"
                className="h-auto justify-start gap-2 py-2.5 text-xs"
                onClick={() => setDrawerSheet(type)}
              >
                <Icon className="size-4 text-primary" /> {label}
              </Button>
            ))}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="p-4">
              <h2 className="mb-2 text-sm font-semibold">Drawer Cash Breakdown</h2>
              <div className="divide-y">
                <KV label="Opening Cash" value={formatINR(summary.opening)} />
                <KV
                  label="(+) CA Cash Received"
                  value={<span className="text-success">+{formatINR(summary.caCash)}</span>}
                />
                <KV
                  label="(+) Cash Added"
                  value={<span className="text-success">+{formatINR(summary.added)}</span>}
                />
                <KV label="(−) Cash Withdrawn" value={formatINR(-summary.withdrawn)} />
                <KV label="(−) Bank Deposits" value={formatINR(-summary.bank)} />
                <KV label="(−) Cash Expenses" value={formatINR(-summary.expenses)} />
                <KV label="(−) Transfers" value={formatINR(-summary.transfer)} />
                <KV label="Expected Cash in Drawer" value={formatINR(summary.expected)} strong />
              </div>
            </Card>

            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Drawer Cash Detail (Note-wise)</h2>
                <Pill tone="primary">{denominationNoteCount(drawerNotes)} notes &amp; coins</Pill>
              </div>
              <p className="mb-3 text-xs text-muted-foreground">
                Live note count in the cash drawer from opening cash, confirmed CA deposits, and
                withdrawals.
              </p>
              <div className="grid grid-cols-3 gap-2">
                {DENOMINATIONS.map((k) => {
                  const qty = drawerNotes[k] ?? 0;
                  const val = qty * k;
                  return (
                    <div
                      key={k}
                      className={`rounded-lg border px-2.5 py-2 ${qty < 0 ? "border-warning/60 bg-warning-soft/30" : qty > 0 ? "bg-card" : "bg-muted/30 opacity-65"}`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="num font-bold text-primary">₹{k}</span>
                        <span className="num whitespace-nowrap rounded bg-muted px-1 py-0.5 text-[11px] font-semibold">
                          × {qty}
                        </span>
                      </div>
                      <div className="num mt-1 text-right text-[11px] font-semibold text-foreground">
                        {formatINR(val)}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="mt-3 flex items-center justify-between rounded-lg border bg-primary-soft/40 px-3 py-2 text-xs">
                <span className="font-medium text-muted-foreground">Note-wise Drawer Total</span>
                <span className="num text-sm font-bold text-primary">
                  {formatINR(denominationTotal(drawerNotes))}
                </span>
              </div>
            </Card>
          </div>

          <Card className="p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold">Physical Cash Count &amp; Variance</h2>
                <p className="text-xs text-muted-foreground">
                  Enter exact note counts (e.g. ₹500 × 20, ₹200 × 10) or total cash to reconcile the
                  drawer.
                </p>
              </div>
              <Button
                variant="secondary"
                onClick={() => {
                  const v = Number(physInput);
                  if (!Number.isFinite(v) || v < 0 || physInput.trim() === "") {
                    toast.error("Enter note counts or a valid physical cash total.");
                    return;
                  }
                  const hasDenoms = denominationNoteCount(physDenoms) > 0;
                  s.setPhysicalCash(v, hasDenoms ? physDenoms : null);
                  toast.success(`Physical cash recorded: ${formatINR(v)}`);
                }}
              >
                Reconcile Cash
              </Button>
            </div>
            <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
              <CashDenominationInput value={physDenoms} onChange={handlePhysDenomChange} />
              <div className="flex flex-col justify-between space-y-3">
                <Field
                  label="Total Physical Cash Counted (₹)"
                  hint="Auto-filled from note counts above, or type total directly."
                >
                  <Input
                    type="number"
                    min="0"
                    placeholder="Enter counted physical cash (₹)"
                    value={physInput}
                    onChange={(e) => setPhysInput(e.target.value)}
                  />
                </Field>
                <div className="divide-y rounded-lg border bg-muted/40 px-3 py-1">
                  <KV label="Expected Cash" value={formatINR(summary.expected)} />
                  <KV
                    label="Physical Cash"
                    value={summary.physical == null ? "Not counted" : formatINR(summary.physical)}
                  />
                  <KV
                    label="Shortage / Excess"
                    strong
                    value={
                      summary.diff == null ? (
                        "—"
                      ) : (
                        <Pill tone={summary.diff < 0 ? "danger" : "success"}>
                          {summary.diff > 0
                            ? `+${formatINR(summary.diff)} Excess`
                            : summary.diff < 0
                              ? `${formatINR(summary.diff)} Shortage`
                              : "Exact Match"}
                        </Pill>
                      )
                    }
                  />
                </div>
              </div>
            </div>
          </Card>

          <Card>
            <CardHead
              title="Drawer Transaction History"
              subtitle={`${s.drawer.length} drawer movements today`}
            />
            <DataTable
              rows={[...s.drawer].reverse()}
              rowKey={(d) => d.id}
              cols={[
                { key: "t", head: "Time", cell: (d) => formatClock(d.time.slice(11, 16)) },
                {
                  key: "ty",
                  head: "Type",
                  cell: (d) => (
                    <Pill
                      tone={["opening", "ca-cash", "add"].includes(d.type) ? "success" : "warning"}
                    >
                      {TXN_LABEL[d.type]}
                    </Pill>
                  ),
                },
                { key: "n", head: "Note", cell: (d) => d.note },
                {
                  key: "dn",
                  head: "Cash Detail (Notes)",
                  cell: (d) => <DenominationBadges denominations={d.denominations} />,
                },
                { key: "by", head: "By", cell: (d) => d.by },
                {
                  key: "a",
                  head: "Amount",
                  align: "right",
                  cell: (d) => (
                    <span
                      className={
                        ["opening", "ca-cash", "add"].includes(d.type)
                          ? "font-semibold text-success"
                          : "font-semibold text-danger"
                      }
                    >
                      {["opening", "ca-cash", "add"].includes(d.type) ? "+" : "-"}
                      {formatINR(d.amount)}
                    </span>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {(tab === "ca" || s.role === "ca") && (
        <div className="space-y-4">
          {/* Pending Deposit Approvals */}
          {pendingDeps.length > 0 && s.role !== "ca" && (
            <Card className="border-warning/60">
              <CardHead
                title="Deposits Awaiting Cashier Confirmation"
                subtitle="Verify physical cash before confirming into drawer"
              />
              <div className="divide-y">
                {pendingDeps.map((d) => (
                  <div
                    key={d.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="space-y-1">
                      <div className="text-sm font-semibold">
                        {employeeName(s, d.caId)} · Shift {d.shift}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {d.type} · {formatClock(d.time.slice(11, 16))} · {d.remarks || "No remarks"}
                      </div>
                      <DenominationBadges denominations={d.denominations} />
                      {d.attachment && <AttachmentLink file={d.attachment} />}
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="num text-base font-bold">{formatINR(d.amount)}</span>
                      <Button
                        size="sm"
                        onClick={() => {
                          s.confirmDeposit(d.id);
                          toast.success("Deposit confirmed and added to cash drawer");
                        }}
                      >
                        <CheckCircle2 className="mr-1 size-4" /> Confirm
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card>
            <CardHead
              title="Individual CA Cash Settlement Accounts"
              subtitle="Today's sales vs UPI, Card, Credit and Cash deposited"
            />
            <DataTable
              rows={caList}
              rowKey={(c) => c.caId}
              cols={[
                {
                  key: "ca",
                  head: "CA",
                  cell: (c) => <span className="font-semibold">{employeeName(s, c.caId)}</span>,
                },
                { key: "s", head: "Total Sales", align: "right", cell: (c) => formatINR(c.sale) },
                { key: "u", head: "UPI", align: "right", cell: (c) => formatINR(c.upi) },
                { key: "cd", head: "Card", align: "right", cell: (c) => formatINR(c.card) },
                { key: "cr", head: "Credit", align: "right", cell: (c) => formatINR(c.credit) },
                {
                  key: "dp",
                  head: "Deposited",
                  align: "right",
                  cell: (c) => <span className="text-success">{formatINR(c.deposited)}</span>,
                },
                {
                  key: "p",
                  head: "Pending / Excess",
                  align: "right",
                  cell: (c) => (
                    <Pill
                      tone={c.balance > 50 ? "danger" : c.balance < -50 ? "warning" : "success"}
                    >
                      {Math.round(c.balance) > 0
                        ? `Pending ${formatINR(c.balance)}`
                        : Math.round(c.balance) < 0
                          ? `Excess ${formatINR(-c.balance)}`
                          : "Settled"}
                    </Pill>
                  ),
                },
              ]}
            />
          </Card>

          <Card>
            <CardHead
              title="All CA Cash Deposits Today"
              subtitle={`${s.deposits.length} deposit entries`}
            />
            <DataTable
              rows={[...s.deposits].reverse()}
              rowKey={(d) => d.id}
              cols={[
                { key: "t", head: "Time", cell: (d) => formatClock(d.time.slice(11, 16)) },
                {
                  key: "ca",
                  head: "CA",
                  cell: (d) => <span className="font-medium">{employeeName(s, d.caId)}</span>,
                },
                { key: "sh", head: "Shift", cell: (d) => `S${d.shift}` },
                {
                  key: "ty",
                  head: "Type",
                  cell: (d) => (
                    <div>
                      <div>{d.type}</div>
                      {d.attachment && <AttachmentLink file={d.attachment} />}
                    </div>
                  ),
                },
                {
                  key: "dn",
                  head: "Cash Detail (Notes)",
                  cell: (d) => <DenominationBadges denominations={d.denominations} />,
                },
                { key: "cs", head: "Cashier", cell: (d) => d.cashier },
                {
                  key: "a",
                  head: "Amount",
                  align: "right",
                  cell: (d) => <b>{formatINR(d.amount)}</b>,
                },
                {
                  key: "st",
                  head: "Status",
                  cell: (d) => (
                    <Pill tone={d.status === "confirmed" ? "success" : "warning"}>{d.status}</Pill>
                  ),
                },
              ]}
            />
          </Card>
        </div>
      )}

      {/* Drawer Action Sheet */}
      <FormSheet
        open={Boolean(drawerSheet)}
        onOpenChange={(o) => {
          if (!o) closeDrawerSheet();
        }}
        title={drawerSheet ? TXN_LABEL[drawerSheet] : "Cash Entry"}
        description="Enter note & coin counts to auto-calculate total cash and update drawer note inventory."
        footer={
          <>
            <Button type="button" variant="outline" className="flex-1" onClick={closeDrawerSheet}>
              Cancel
            </Button>
            <Button type="submit" form="drawer-form" className="flex-1">
              Record Entry
            </Button>
          </>
        }
      >
        <form id="drawer-form" onSubmit={saveDrawerTxn} className="space-y-3.5">
          <CashDenominationInput value={dDenoms} onChange={handleDrawerDenomChange} />
          <Field
            label="Total Amount (₹)"
            hint={
              denominationTotal(dDenoms) > 0
                ? "Auto-calculated from note breakdown above."
                : "Or type amount directly if no note breakdown."
            }
          >
            <Input
              type="number"
              min="1"
              value={dAmt}
              onChange={(e) => {
                setDAmt(e.target.value);
                if (denominationNoteCount(dDenoms) > 0) setDDenoms({});
              }}
              required
            />
          </Field>
          <Field label="Note / Reference">
            <Textarea
              value={dNote}
              onChange={(e) => setDNote(e.target.value)}
              placeholder="Bank slip, voucher or remarks..."
            />
          </Field>
        </form>
      </FormSheet>

      {/* CA Deposit Sheet */}
      <FormSheet
        open={depOpen}
        onOpenChange={(o) => {
          if (!o) closeDepositSheet();
        }}
        title="Record CA Cash Deposit"
        description="Enter the note counts handed over by the Customer Attendant (e.g. ₹500 × 20, ₹200 × 10)."
        footer={
          <>
            <Button type="button" variant="outline" className="flex-1" onClick={closeDepositSheet}>
              Cancel
            </Button>
            <Button type="submit" form="dep-form" className="flex-1">
              Submit Deposit
            </Button>
          </>
        }
      >
        <form id="dep-form" onSubmit={saveDeposit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Customer Attendant">
              <NativeSelect
                value={depCa}
                onChange={(e) => setDepCa(e.target.value)}
                disabled={s.role === "ca"}
              >
                {cas.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <Field label="Shift">
              <NativeSelect
                value={depShift}
                onChange={(e) => setDepShift(Number(e.target.value) as ShiftId)}
              >
                {s.shifts.map((sh) => (
                  <option key={sh.id} value={sh.id}>
                    Shift {sh.id}
                  </option>
                ))}
              </NativeSelect>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Deposit Type">
              <NativeSelect
                value={depType}
                onChange={(e) => setDepType(e.target.value as CashDeposit["type"])}
              >
                <option value="Cash">Cash</option>
                <option value="Cash + Coins">Cash + Coins</option>
                <option value="Bank Transfer">Bank Transfer</option>
              </NativeSelect>
            </Field>
            <Field label="Total Amount (₹)">
              <Input
                type="number"
                min="1"
                value={depAmt}
                onChange={(e) => {
                  setDepAmt(e.target.value);
                  if (denominationNoteCount(depDenoms) > 0) setDepDenoms({});
                }}
                required
              />
            </Field>
          </div>
          {depType !== "Bank Transfer" && (
            <CashDenominationInput
              value={depDenoms}
              onChange={handleDepDenomChange}
              includeCoins={depType === "Cash + Coins"}
            />
          )}
          <Field label="Receiving Cashier">
            <Input value={depCashier} onChange={(e) => setDepCashier(e.target.value)} required />
          </Field>
          <Field label="Remarks">
            <Textarea
              value={depRemarks}
              onChange={(e) => setDepRemarks(e.target.value)}
              placeholder="Mid-shift drop / shift handover..."
            />
          </Field>
          <Field label="Receipt / Photo Attachment">
            <FileAttachment
              label="Attach deposit slip photo"
              value={depPhoto}
              onChange={setDepPhoto}
            />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
