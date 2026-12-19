"use client";

import * as React from "react";
import { AlarmClock, CalendarClock, Check, CheckCircle2, Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { TODAY } from "@/data/mock";
import { addDays, daysBetween, formatClock, formatDate } from "@/lib/format";
import {
  Card,
  Field,
  Input,
  NativeSelect,
  PageHeader,
  Pill,
  Segmented,
  Stat,
  Textarea,
} from "@/components/shared/kit";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import type { Reminder, ReminderCategory } from "@/data/types";

const CATEGORIES: ReminderCategory[] = [
  "Tank refill",
  "Low fuel stock",
  "Fuel tanker arrival",
  "Licence renewal",
  "Insurance renewal",
  "Equipment maintenance",
  "Salary payment",
  "Customer credit collection",
  "Pending CA settlements",
  "Shift closing",
  "General",
];

type Filter = "open" | "today" | "upcoming" | "done";
export function RemindersView() {
  const s = useApp();
  const [filter, setFilter] = React.useState<Filter>("open");
  const [open, setOpen] = React.useState(false);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [category, setCategory] = React.useState<ReminderCategory>("General");
  const [date, setDate] = React.useState(TODAY);
  const [time, setTime] = React.useState("10:00");
  const [priority, setPriority] = React.useState<Reminder["priority"]>("Medium");
  const [recurrence, setRecurrence] = React.useState<Reminder["recurrence"]>("None");
  const [assignee, setAssignee] = React.useState("Owner");
  const rows = s.reminders
    .filter((r) =>
      filter === "done"
        ? r.done
        : filter === "today"
          ? !r.done && r.date === TODAY
          : filter === "upcoming"
            ? !r.done && r.date > TODAY
            : !r.done,
    )
    .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !date) {
      toast.error("Enter a reminder title and date.");
      return;
    }
    s.addReminder({
      title: title.trim(),
      description: description.trim(),
      category,
      date,
      time,
      priority,
      recurrence,
      assignee: assignee.trim() || "Owner",
    });
    toast.success("Reminder scheduled");
    setOpen(false);
    setTitle("");
    setDescription("");
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Reminders"
        subtitle="Station compliance, maintenance and daily operating follow-ups"
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus className="size-4" /> Add Reminder
          </Button>
        }
      />
      <div className="grid grid-cols-3 gap-3">
        <Stat
          label="Open Reminders"
          value={s.reminders.filter((r) => !r.done).length}
          icon={AlarmClock}
          tone="primary"
        />
        <Stat
          label="Due Today"
          value={s.reminders.filter((r) => !r.done && r.date <= TODAY).length}
          sub="Includes overdue"
          icon={CalendarClock}
          tone="warning"
        />
        <Stat
          label="Completed"
          value={s.reminders.filter((r) => r.done).length}
          icon={CheckCircle2}
          tone="success"
        />
      </div>
      <Segmented
        value={filter}
        onChange={setFilter}
        options={[
          { value: "open", label: "All open" },
          { value: "today", label: "Today" },
          { value: "upcoming", label: "Upcoming" },
          { value: "done", label: "Completed" },
        ]}
      />
      <div className="space-y-3">
        {rows.map((r) => {
          const overdue = !r.done && r.date < TODAY;
          const soon = !r.done && daysBetween(TODAY, r.date) <= 1;
          return (
            <Card key={r.id} className={r.done ? "opacity-65" : ""}>
              <div className="flex items-start gap-3 p-4">
                <button
                  aria-label={r.done ? `Reopen ${r.title}` : `Complete ${r.title}`}
                  onClick={() => {
                    s.toggleReminder(r.id);
                    toast.success(r.done ? "Reminder reopened" : "Reminder completed");
                  }}
                  className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${r.done ? "bg-success text-success-foreground" : "hover:bg-muted"}`}
                >
                  {r.done && <Check className="size-4" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className={`text-sm font-semibold ${r.done ? "line-through" : ""}`}>
                      {r.title}
                    </h2>
                    <Pill
                      tone={
                        r.priority === "High"
                          ? "danger"
                          : r.priority === "Medium"
                            ? "warning"
                            : "muted"
                      }
                    >
                      {r.priority}
                    </Pill>
                    {r.recurrence !== "None" && <Pill tone="primary">{r.recurrence}</Pill>}
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">{r.description}</p>
                  <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span
                      className={
                        overdue
                          ? "font-semibold text-danger"
                          : soon
                            ? "font-semibold text-warning-foreground"
                            : ""
                      }
                    >
                      {formatDate(r.date)} · {formatClock(r.time)}
                      {overdue ? " · Overdue" : ""}
                    </span>
                    <span>{r.category}</span>
                    <span>Assigned to {r.assignee}</span>
                  </div>
                </div>
              </div>
            </Card>
          );
        })}
        {!rows.length && (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            No reminders in this view.
          </Card>
        )}
      </div>
      <FormSheet
        open={open}
        onOpenChange={setOpen}
        title="Schedule Reminder"
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="reminder-form" className="flex-1">
              Save Reminder
            </Button>
          </>
        }
      >
        <form id="reminder-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Title">
            <Input value={title} onChange={(e) => setTitle(e.target.value)} />
          </Field>
          <Field label="Description">
            <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
          </Field>
          <Field label="Category">
            <NativeSelect
              value={category}
              onChange={(e) => setCategory(e.target.value as ReminderCategory)}
            >
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date">
              <Input
                type="date"
                min={addDays(TODAY, -365)}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </Field>
            <Field label="Time">
              <Input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority">
              <NativeSelect
                value={priority}
                onChange={(e) => setPriority(e.target.value as Reminder["priority"])}
              >
                <option>High</option>
                <option>Medium</option>
                <option>Low</option>
              </NativeSelect>
            </Field>
            <Field label="Repeat">
              <NativeSelect
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as Reminder["recurrence"])}
              >
                <option>None</option>
                <option>Daily</option>
                <option>Weekly</option>
                <option>Monthly</option>
                <option>Yearly</option>
              </NativeSelect>
            </Field>
          </div>
          <Field label="Assign To">
            <Input value={assignee} onChange={(e) => setAssignee(e.target.value)} />
          </Field>
        </form>
      </FormSheet>
    </div>
  );
}
