export const permissions = {
  directory: "View team",
  invite: "Manage invitations",
  edit: "Manage member access",
  suspend: "Suspend and restore members",
  remove: "Remove members",
  audit: "Read security log",
  rename: "Rename workspace",
};
export const roles = {
  owner: Object.keys(permissions),
  admin: ["directory", "invite", "edit", "suspend", "remove", "audit", "rename"],
  manager: ["directory", "invite"],
  member: ["directory"],
  viewer: [],
};
export function canAssign(actor, role, grants) {
  const order = Object.keys(roles);
  return (
    Object.hasOwn(roles, role) &&
    Object.hasOwn(roles, actor.role) &&
    (actor.role === "owner" || order.indexOf(actor.role) < order.indexOf(role)) &&
    grants.every((key) => roles[role].includes(key) && actor.permissions.includes(key)) &&
    (role !== "owner" || roles.owner.every((key) => grants.includes(key)))
  );
}
export function canManage(actor, target) {
  return (
    String(actor.userId) !== String(target.userId) &&
    canAssign(actor, target.role, target.permissions)
  );
}
