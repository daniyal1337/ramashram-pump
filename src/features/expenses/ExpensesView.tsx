"use client";

import * as React from "react";
import { Banknote, Plus, Receipt, Search, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { useApp, roleName } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { formatDate, formatINR } from "@/lib/format";
import {
  Card,
  CardHead,
  DataTable,
  Field,
  Input,
  NativeSelect,
  PageHeader,
  Pill,
  Stat,
  Textarea,
} from "@/components/shared/kit";
import { AttachmentLink, FileAttachment } from "@/components/shared/FileAttachment";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import type { Attachment, ExpenseCategory } from "@/data/types";

const CATEGORIES: ExpenseCategory[] = [
  "Electricity",
  "Employee expenses",
  "Maintenance",
  "Cleaning",
  "Repairs",
  "Office expenses",
  "Transportation",
  "Other expenses",
];

export function ExpensesView() {
  const s = useApp();
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [category, setCategory] = React.useState("All");
  const [method, setMethod] = React.useState("All");
  const [newCategory, setNewCategory] = React.useState<ExpenseCategory>("Maintenance");
  const [description, setDescription] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [newMethod, setNewMethod] = React.useState<"Cash" | "UPI" | "Bank" | "Card">("Cash");
  const [paidBy, setPaidBy] = React.useState(roleName(s.role));
  const [note, setNote] = React.useState("");
  const [receipt, setReceipt] = React.useState<Attachment | null>(null);
  const rows = s.expenses.filter(
    (e) =>
      (category === "All" || e.category === category) &&
      (method === "All" || e.method === method) &&
      `${e.description} ${e.paidBy} ${e.note}`.toLowerCase().includes(query.toLowerCase()),
  );
  const today = s.expenses.filter((e) => e.date === TODAY);
  const cash = s.expenses.filter((e) => e.method === "Cash").reduce((a, e) => a + e.amount, 0);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim() || Number(amount) <= 0) {
      toast.error("Enter a description and valid expense amount.");
      return;
    }
    s.addExpense({
      date: TODAY,
      category: newCategory,
      description: description.trim(),
      amount: Number(amount),
      method: newMethod,
      paidBy: paidBy.trim(),
      note: note.trim(),
      hasReceipt: Boolean(receipt),
      ...(receipt ? { attachment: receipt } : {}),
    });
    toast.success(`${formatINR(Number(amount))} expense recorded`);
    setOpen(false);
    setDescription("");
    setAmount("");
    setNote("");
    setReceipt(null);
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Expenses"
        subtitle="Daily petty cash and station operating expenditure"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add Expense
          </Button>
        }
      />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat
          label="Today's Expenses"
          value={formatINR(today.reduce((a, e) => a + e.amount, 0))}
          sub={`${today.length} entries`}
          icon={Receipt}
          tone="warning"
        />
        <Stat
          label="All Recorded Expenses"
          value={formatINR(s.expenses.reduce((a, e) => a + e.amount, 0))}
          sub={`${s.expenses.length} entries`}
          tone="primary"
        />
        <Stat
          label="Cash Expenses"
          value={formatINR(cash)}
          sub="Included in drawer reconciliation"
          icon={Banknote}
          tone="danger"
        />
        <Stat
          label="With Receipts"
          value={`${s.expenses.filter((e) => e.hasReceipt).length}/${s.expenses.length}`}
          sub={`${s.expenses.filter((e) => !e.hasReceipt).length} receipts missing`}
          icon={WalletCards}
          tone="accent"
        />
      </div>
      <div className="grid gap-4 xl:grid-cols-[1fr_280px]">
        <Card>
          <div className="flex flex-col gap-2 border-b p-3 md:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
              <Input
                className="pl-9"
                placeholder="Search expenses…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <NativeSelect
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="md:w-44"
            >
              <option value="All">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
            <NativeSelect
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="md:w-36"
            >
              <option value="All">All methods</option>
              <option>Cash</option>
              <option>UPI</option>
              <option>Bank</option>
              <option>Card</option>
            </NativeSelect>
          </div>
          <DataTable
            rows={rows}
            tableFrom="medium"
            rowKey={(e) => e.id}
            cols={[
              { key: "date", head: "Date", cell: (e) => formatDate(e.date) },
              {
                key: "expense",
                head: "Expense",
                className: "min-w-40 whitespace-normal",
                cell: (e) => (
                  <div>
                    <div className="font-medium">{e.description}</div>
                    <div className="text-xs text-muted-foreground">
                      {e.paidBy}
                      {e.note ? ` · ${e.note}` : ""}
                    </div>
                  </div>
                ),
              },
              {
                key: "category",
                head: "Category",
                cell: (e) => <Pill tone="muted">{e.category}</Pill>,
              },
              { key: "method", head: "Method", cell: (e) => e.method },
              {
                key: "receipt",
                head: "Receipt",
                cell: (e) =>
                  e.attachment ? (
                    <AttachmentLink file={e.attachment} />
                  ) : (
                    <Pill tone={e.hasReceipt ? "success" : "warning"}>
                      {e.hasReceipt ? "Attached" : "Missing"}
                    </Pill>
                  ),
              },
              {
                key: "amount",
                head: "Amount",
                align: "right",
                cell: (e) => <b>{formatINR(e.amount)}</b>,
              },
            ]}
            mobile={(e) => (
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{e.description}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {formatDate(e.date)} · {e.paidBy}
                    </div>
                  </div>
                  <b className="num">{formatINR(e.amount)}</b>
                </div>
                <div className="mt-2 flex gap-2">
                  <Pill tone="muted">{e.category}</Pill>
                  <Pill tone="primary">{e.method}</Pill>
                  {!e.hasReceipt && <Pill tone="warning">No receipt</Pill>}
                  {e.attachment && <AttachmentLink file={e.attachment} />}
                </div>
              </div>
            )}
          />
        </Card>
        <Card>
          <CardHead title="By Category" subtitle="All recorded expenditure" />
          <div className="space-y-3 p-4">
            {CATEGORIES.map((c) => {
              const sum = s.expenses
                .filter((e) => e.category === c)
                .reduce((a, e) => a + e.amount, 0);
              const max = Math.max(
                ...CATEGORIES.map((x) =>
                  s.expenses.filter((e) => e.category === x).reduce((a, e) => a + e.amount, 0),
                ),
                1,
              );
              return (
                <button key={c} className="block w-full text-left" onClick={() => setCategory(c)}>
                  <div className="mb-1 flex justify-between gap-2 text-xs">
                    <span>{c}</span>
                    <b className="num">{formatINR(sum)}</b>
                  </div>
                  <div className="h-1.5 rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-accent"
                      style={{ width: `${(sum / max) * 100}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </Card>
      </div>
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Add Expense"
        description={`Recorded on ${formatDate(TODAY)} · cash expenses affect the drawer.`}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="expense-form" className="flex-1">
              Save Expense
            </Button>
          </>
        }
      >
        <form id="expense-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Category">
            <NativeSelect
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as ExpenseCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          </Field>
          <Field label="Description">
            <Input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Dispenser filter replacement"
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Amount (₹)">
              <Input
                type="number"
                min="1"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </Field>
            <Field label="Payment Method">
              <NativeSelect
                value={newMethod}
                onChange={(e) => setNewMethod(e.target.value as typeof newMethod)}
              >
                <option>Cash</option>
                <option>UPI</option>
                <option>Bank</option>
                <option>Card</option>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Paid By">
            <Input value={paidBy} onChange={(e) => setPaidBy(e.target.value)} />
          </Field>
          <Field label="Note">
            <Textarea value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <FileAttachment
            label="Attach receipt photo or PDF"
            value={receipt}
            onChange={setReceipt}
          />
        </form>
      </FormSheet>
    </div>
  );
}
