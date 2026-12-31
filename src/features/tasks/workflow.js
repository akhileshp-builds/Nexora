export const statuses = ["Backlog", "To Do", "In Progress", "Review", "Done"];
export const priorities = ["Critical", "High", "Medium", "Low", "Lowest"];
export const types = ["Task", "Bug", "Feature", "Improvement", "Subtask"];
export function destinations(t, user, lead) {
  if (t.status === "Done") return lead ? ["To Do"] : [];
  if (t.status === "Review") return t.reviewer === user ? ["In Progress", "Done"] : [];
  if (!lead && t.assignee !== user) return [];
  return {
    Backlog: ["To Do"],
    "To Do": ["Backlog", "In Progress"],
    "In Progress": ["To Do", "Review"],
  }[t.status];
}
export function ordered(tasks, task, status, index) {
  const column = tasks
    .filter((t) => t.status === status && t._id !== task._id)
    .sort((a, b) => a.position - b.position);
  column.splice(index ?? column.length, 0, { ...task, status });
  return column.map((t, position) => ({ ...t, position }));
}
