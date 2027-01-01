export const sections = {
  dashboard: "Dashboard",
  work: "My Work",
  projects: "Projects",
  tasks: "Tasks",
  time: "Time Tracking",
  team: "Team",
  notifications: "Notifications",
  messages: "Messages",
  resources: "Resources",
  reports: "Reports",
  calendar: "Calendar",
  starred: "Starred",
  recents: "Recents",
  activity: "Activity",
  admin: "Admin",
  settings: "Settings",
};
export function availableViews(actor) {
  const manage = actor.permissions.some((key) =>
    ["invite", "edit", "suspend", "remove", "audit", "rename"].includes(key),
  );
  return Object.keys(sections).filter((key) => key !== "admin" || manage);
}
export function canCreateProject(actor) {
  return ["admin", "owner"].includes(actor.role) && actor.status === "active";
}
