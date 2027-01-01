import "server-only";
import { DateTime } from "luxon";
import { ApiError } from "../../../server/http/errors.js";
import { membership } from "../../projects/server/project.service.js";
import { Project } from "../../projects/server/project.model.js";
import { ProjectMembership } from "../../projects/server/project-access.model.js";
import { Membership } from "../../workspaces/server/models/workspace.model.js";
import { User } from "../../identity/server/models/user.model.js";
export function windowFor({ from, to, zone }, now) {
  const first = DateTime.fromISO(from, { zone }),
    last = DateTime.fromISO(to, { zone });
  if (first.toISODate() !== from || last.toISODate() !== to) throw new ApiError("INVALID_REQUEST");
  const start = first.toJSDate(),
    end = last.plus({ days: 1 }).startOf("day").toJSDate();
  return {
    start,
    end,
    until: new Date(Math.min(+end, +now)),
    today: DateTime.fromJSDate(now, { zone }).toISODate(),
    zone,
  };
}
export async function scopeFor(workspaceId, userId, q, session) {
  const actor = await membership(workspaceId, userId, session);
  const admin = ["owner", "admin"].includes(actor.role);
  if (!admin && q.member && q.member !== String(userId)) throw new ApiError("FORBIDDEN");
  const grants = await ProjectMembership.distinct("projectId", {
    workspaceId,
    userId,
    generation: actor.generation,
  }).session(session);
  const projects = await Project.find({
    workspaceId,
    archivedAt: null,
    $or: [{ _id: { $in: grants } }, { leadId: userId, generation: actor.generation }],
  })
    .select("name status")
    .session(session)
    .sort({ name: 1, _id: 1 })
    .lean();
  const selected = projects.filter((p) => !q.project || String(p._id) === q.project);
  if (q.project && !selected.length) throw new ApiError("NOT_FOUND");
  const members = admin
    ? await Membership.distinct("userId", { workspaceId, status: "active" }).session(session)
    : [actor.userId];
  const users = await User.find({ _id: { $in: members }, status: "active" })
    .select("displayName")
    .session(session)
    .sort({ displayName: 1, _id: 1 })
    .lean();
  const member = users.find((u) => String(u._id) === q.member)?._id;
  if (q.member && !member) throw new ApiError("NOT_FOUND");
  return {
    admin,
    actor,
    member,
    users,
    projects,
    selected,
    scope: { workspaceId: actor.workspaceId, projectId: { $in: selected.map((p) => p._id) } },
  };
}
