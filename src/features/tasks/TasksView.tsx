"use client";

import * as React from "react";
import { Camera, Check, CheckCircle2, ClipboardCheck, MessageSquare, Plus } from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/store/app-store";
import { formatClock } from "@/lib/format";
import { Card, Field, Input, PageHeader, Pill, Stat, Textarea } from "@/components/shared/kit";
import { AttachmentLink, FileAttachment } from "@/components/shared/FileAttachment";
import { FormSheet } from "@/components/shared/FormSheet";
import { Button } from "@/components/ui/button";
import type { Attachment, DailyTask } from "@/data/types";

export function TasksView() {
  const s = useApp();
  const [addOpen, setAddOpen] = React.useState(false);
  const [selected, setSelected] = React.useState<DailyTask | null>(null);
  const [title, setTitle] = React.useState("");
  const [assignee, setAssignee] = React.useState("Anil Bhatia");
  const [dueTime, setDueTime] = React.useState("18:00");
  const [comment, setComment] = React.useState("");
  const [photo, setPhoto] = React.useState<Attachment | null>(null);
  const myName = s.employees.find((e) => e.id === s.caSelfId)?.name;
  const tasks = s.role === "ca" ? s.tasks.filter((t) => t.assignee === myName) : s.tasks;
  const done = tasks.filter((t) => t.done).length;
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Enter a task title.");
      return;
    }
    s.addTask({ title: title.trim(), assignee: assignee.trim(), dueTime });
    toast.success("Daily task assigned");
    setAddOpen(false);
    setTitle("");
  };
  const saveUpdate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (!comment.trim() && !photo) {
      toast.error("Add a comment or attach a photo.");
      return;
    }
    if (comment.trim()) s.commentTask(selected.id, comment.trim());
    if (photo) s.addTaskPhoto(selected.id, photo);
    toast.success("Task update saved");
    setSelected(null);
    setComment("");
    setPhoto(null);
  };
  return (
    <div className="space-y-5">
      <PageHeader
        title="Daily Tasks"
        subtitle="Opening, shift and closing checklist with staff accountability"
        actions={
          s.role !== "ca" && (
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="size-4" /> Assign Task
            </Button>
          )
        }
      />
      <div className="grid grid-cols-3 gap-3">
        <Stat
          label="Checklist Progress"
          value={`${done}/${tasks.length}`}
          sub={`${tasks.length ? Math.round((done / tasks.length) * 100) : 0}% complete`}
          icon={ClipboardCheck}
          tone="primary"
        />
        <Stat label="Pending" value={tasks.length - done} icon={CheckCircle2} tone="warning" />
        <Stat
          label="Updates & Photos"
          value={tasks.reduce((a, t) => a + t.comments.length + t.photos, 0)}
          icon={Camera}
          tone="accent"
        />
      </div>
      <Card>
        <div className="divide-y">
          {tasks.map((t) => (
            <div key={t.id} className="flex items-start gap-3 px-4 py-3">
              <button
                aria-label={t.done ? `Reopen ${t.title}` : `Complete ${t.title}`}
                onClick={() => {
                  s.toggleTask(t.id);
                  setSelected((old) => (old?.id === t.id ? { ...old, done: !old.done } : old));
                }}
                className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${t.done ? "bg-success text-success-foreground" : "hover:bg-muted"}`}
              >
                {t.done && <Check className="size-4" />}
              </button>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-sm font-medium ${t.done ? "text-muted-foreground line-through" : ""}`}
                  >
                    {t.title}
                  </span>
                  {t.done && (
                    <Pill tone="success">Done {t.doneAt ? formatClock(t.doneAt) : ""}</Pill>
                  )}
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {t.assignee} · Due {formatClock(t.dueTime)}
                </div>
                {t.comments.map((c, i) => (
                  <div key={i} className="mt-2 rounded-lg bg-muted px-3 py-2 text-xs">
                    <MessageSquare className="mr-1 inline size-3" />
                    {c}
                  </div>
                ))}
                {t.attachments && (
                  <div className="mt-2 flex flex-wrap gap-3">
                    {t.attachments.map((file, i) => (
                      <AttachmentLink key={i} file={file} />
                    ))}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {t.photos > 0 && (
                  <Pill tone="primary">
                    <Camera className="size-3" />
                    {t.photos}
                  </Pill>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setSelected(t);
                    setComment("");
                    setPhoto(null);
                  }}
                >
                  Update
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <FormSheet
        open={addOpen}
        onOpenChange={setAddOpen}
        title="Assign Daily Task"
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setAddOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="task-form" className="flex-1">
              Assign Task
            </Button>
          </>
        }
      >
        <form id="task-form" onSubmit={submit} className="space-y-3.5">
          <Field label="Task">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Check fire extinguishers"
            />
          </Field>
          <Field label="Assign To">
            <Input
              list="staff-names"
              value={assignee}
              onChange={(e) => setAssignee(e.target.value)}
            />
            <datalist id="staff-names">
              {s.employees.map((e) => (
                <option key={e.id} value={e.name} />
              ))}
            </datalist>
          </Field>
          <Field label="Due Time">
            <Input type="time" value={dueTime} onChange={(e) => setDueTime(e.target.value)} />
          </Field>
        </form>
      </FormSheet>
      <FormSheet
        open={Boolean(selected)}
        onOpenChange={(o) => !o && setSelected(null)}
        title="Task Update"
        description={selected?.title ?? ""}
        footer={
          <>
            <Button variant="outline" className="flex-1" onClick={() => setSelected(null)}>
              Cancel
            </Button>
            <Button type="submit" form="task-update-form" className="flex-1">
              Save Update
            </Button>
          </>
        }
      >
        <form id="task-update-form" onSubmit={saveUpdate} className="space-y-4">
          <Field label="Comment">
            <Textarea
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Add observations or completion notes…"
            />
          </Field>
          <FileAttachment label="Attach verification photo" value={photo} onChange={setPhoto} />
        </form>
      </FormSheet>
    </div>
  );
}
