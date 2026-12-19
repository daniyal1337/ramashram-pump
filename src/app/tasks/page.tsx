import { TasksView } from "@/features/tasks/TasksView";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata(
  "Daily Tasks",
  "Assign station checklists, track completion times, add shift comments and attach verification photos.",
);

export default function TasksPage() {
  return <TasksView />;
}
