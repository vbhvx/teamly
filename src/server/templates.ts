
export interface WorkspaceTemplate {
  key: string;
  name: string;
  description: string;
  tasks: Array<{ title: string; status: "todo" | "in_progress" | "blocked" | "done"; priority: "low" | "medium" | "high" | "urgent" }>;
}

export const TEMPLATES: WorkspaceTemplate[] = [
  {
    key: "sprint",
    name: "Sprint board",
    description: "Two-week sprint with planning, build and review work.",
    tasks: [
      { title: "Sprint planning", status: "done", priority: "high" },
      { title: "Build the first story", status: "in_progress", priority: "high" },
      { title: "Review open pull requests", status: "todo", priority: "medium" },
      { title: "Sprint demo and retro", status: "todo", priority: "low" },
    ],
  },
  {
    key: "bugs",
    name: "Bug tracker",
    description: "Triage, fix and verify incoming bugs by priority.",
    tasks: [
      { title: "Triage new reports", status: "todo", priority: "high" },
      { title: "Reproduce the checkout error", status: "in_progress", priority: "urgent" },
      { title: "Waiting on logs from support", status: "blocked", priority: "medium" },
      { title: "Verify the login fix", status: "todo", priority: "medium" },
    ],
  },
  {
    key: "content",
    name: "Content calendar",
    description: "Plan, write and publish posts on a schedule.",
    tasks: [
      { title: "Pick this month's topics", status: "done", priority: "medium" },
      { title: "Draft the launch post", status: "in_progress", priority: "high" },
      { title: "Edit and schedule", status: "todo", priority: "medium" },
      { title: "Publish and share", status: "todo", priority: "low" },
    ],
  },
];

export const getTemplate = (key: string): WorkspaceTemplate | undefined => TEMPLATES.find((t) => t.key === key);
