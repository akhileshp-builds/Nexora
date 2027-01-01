export const labels = {
  initial: "At start",
  velocity: "Velocity",
  carry: "Carried",
  closed: "Closed",
  projects: "Projects",
  activeProjects: "Active projects",
  total: "Tasks",
  assigned: "Assigned",
  unassigned: "Unassigned",
  done: "Done now",
  completed: "Completed in period",
  pending: "Pending",
  blocked: "Blocked",
  overdue: "Overdue",
  dated: "Dated completions",
  onTime: "On time",
  punctuality: "On-time rate",
  undated: "Undated completions",
  missingDue: "Pending without date",
  accepted: "Accepted",
  returned: "Returned",
  acceptance: "Review acceptance",
  reopened: "Reopened tasks",
  active: "Active hours",
  paused: "Paused hours",
  open: "Open sessions",
  estimate: "Estimates (h)",
  estimated: "Tasks estimated",
  pendingEstimated: "Pending with estimate",
  remaining: "Pending estimates (h)",
  planned: "Paired estimate (h)",
  actual: "Paired actual (h)",
  paired: "Matched tasks",
  progress: "Progress",
  milestones: "Milestones",
  achieved: "Milestones done",
  milestoneRate: "Milestone completion",
};
export const categories = [
  [
    "Workspace overview",
    "activeProjects completed overdue active",
    "total pending completed overdue progress active",
    "pending",
  ],
  [
    "Project performance",
    "projects progress milestoneRate blocked",
    "total done progress milestones achieved milestoneRate planned actual paired",
    "progress",
  ],
  [
    "Employee performance",
    "completed punctuality acceptance blocked",
    "assigned pending blocked completed onTime dated punctuality accepted returned acceptance reopened paired planned actual",
    "blocked",
  ],
  [
    "Task completion",
    "completed done pending progress",
    "assigned unassigned total pending done progress completed",
    "completed",
  ],
  [
    "Time tracking",
    "active paused planned actual",
    "active paused open paired planned actual",
    "active",
  ],
  [
    "Workload distribution",
    "assigned pending blocked remaining",
    "assigned pending blocked overdue estimated estimate pendingEstimated remaining",
    "pending",
  ],
  [
    "Deadlines and overdue",
    "overdue punctuality onTime missingDue",
    "pending overdue missingDue completed dated undated onTime punctuality",
    "overdue",
  ],
  [
    "Review and quality",
    "acceptance accepted returned reopened",
    "accepted returned acceptance reopened blocked",
    "returned",
  ],
].map(([title, cards, fields, bar]) => ({
  title,
  cards: cards.split(" "),
  fields: fields.split(" "),
  bar,
}));
export const rateKeys = ["progress", "milestoneRate", "punctuality", "acceptance"];
export function display(key, value) {
  if (value == null) return "—";
  return (
    value.toLocaleString(undefined, { maximumFractionDigits: 2 }) +
    (rateKeys.includes(key) ? "%" : "")
  );
}
export function note(key, r) {
  const detail = {
    activeProjects: r.projects + " in scope",
    progress: r.done + " / " + r.total,
    milestoneRate: r.achieved + " / " + r.milestones,
    punctuality: r.onTime + " / " + r.dated + " dated",
    acceptance: r.accepted + " / " + (r.accepted + r.returned) + " decisions",
    planned: r.paired + " matched tasks",
    actual: r.paired + " matched tasks",
    remaining: r.pendingEstimated + " / " + r.pending + " estimated",
    active: r.open ? "Provisional" : "Selected period",
  };
  return (
    detail[key] ??
    (["completed", "accepted", "returned", "paused", "reopened", "onTime"].includes(key)
      ? "Selected period"
      : "Current snapshot")
  );
}
export async function download(data, format) {
  const { delimited, excel } = await import("../resources/exchange");
  const keys = Object.keys(labels).filter(
    (k) => !["initial", "velocity", "carry", "closed"].includes(k),
  );
  const values = (r) => keys.map((k) => r[k] ?? "");
  const matrix = [
    ["Nexora reports", data.asOf],
    ...Object.entries(data.filters),
    ["Time scope", data.admin ? "Permitted workers" : "Self only"],
    ["Snapshot", "Current task states and milestones"],
    ["Period", "Completions, review decisions and worked time"],
    [],
    ["Scope", "Name", ...keys.map((k) => labels[k] + (rateKeys.includes(k) ? " (%)" : ""))],
    ["Summary", "All selected", ...values(data.summary)],
    ...data.projects.map((r) => ["Project", r.name, ...values(r)]),
    ...data.people.map((r) => ["Employee", r.name, ...values(r)]),
    [],
    ["Sprint", "Closed", "At start", "At close", "Velocity", "Carried", "Progress (%)"],
    ...data.sprints.map((s) => [
      s.name,
      s.closed,
      s.initial,
      s.total,
      s.velocity,
      s.carry,
      s.progress ?? "",
    ]),
    [],
    ["Day", "Completions"],
    ...data.daily.map((r) => [r.date, r.completed]),
    [],
    ["Status", "Tasks"],
    ...data.workflow.map((r) => [r.name, r.value]),
  ];
  const blob =
    format === "csv"
      ? new Blob([delimited(matrix.map((row) => row.map((v) => String(v))))], {
          type: "text/csv;charset=utf-8",
        })
      : await excel(matrix);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "nexora-reports-" + data.filters.from + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
