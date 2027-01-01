import "server-only";
import { Sprint } from "../../planning/server/sprint.model.js";
import { planSprint } from "../../planning/server/sprint.service.js";
import { projectTasks } from "../../tasks/server/task.repository.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
import { syncProject } from "../../chat/server/rooms.js";
import { notify } from "../../notifications/server/notify.js";
import mongoose from "mongoose";
import { Project } from "./project.model.js";
import { ProjectMembership, Folder, Milestone, ProjectActivity } from "./project-access.model.js";
import {
  Membership,
  Workspace,
  AuditLog,
  prepare,
} from "../../workspaces/server/models/workspace.model.js";
import { User } from "../../identity/server/models/user.model.js";
import { ApiError } from "../../../server/http/errors.js";
const check = (condition, code = "FORBIDDEN") => {
  if (!condition) throw new ApiError(code);
};
const admin = (actor) => ["owner", "admin"].includes(actor.role);
const generation = (actor) => actor.generation ?? 1;
export async function membership(workspaceId, userId, session) {
  const actor = await Membership.findOne({ workspaceId, userId, status: "active" }).session(
    session,
  );
  check(actor, "NOT_FOUND");
  return actor;
}
export async function visibleProjects(
  workspaceId,
  actor,
  session = null,
  projection = null,
  ids = null,
) {
  const grants = await ProjectMembership.distinct("projectId", {
    workspaceId,
    userId: actor.userId,
    generation: generation(actor),
    ...(ids ? { projectId: { $in: ids } } : {}),
  }).session(session);
  return Project.find({
    workspaceId,
    ...(ids ? { _id: { $in: ids } } : {}),
    $or: [
      { visibility: "workspace", archivedAt: null },
      { leadId: actor.userId, generation: generation(actor) },
      { _id: { $in: grants } },
    ],
  })
    .select(projection)
    .sort({ createdAt: -1 })
    .session(session)
    .lean();
}
export async function projectAccess(workspaceId, actor, projectId, session) {
  const project = await Project.findOne({ _id: projectId, workspaceId }).session(session);
  check(project, "NOT_FOUND");
  const lead =
    String(project.leadId) === String(actor.userId) && project.generation === generation(actor);
  const grant = await ProjectMembership.findOne({
    workspaceId,
    projectId,
    userId: actor.userId,
    generation: generation(actor),
  }).session(session);
  check(lead || grant || (project.visibility === "workspace" && !project.archivedAt), "NOT_FOUND");
  return {
    project,
    role: lead ? "lead" : grant?.role === "contributor" ? "contributor" : "viewer",
  };
}
export const record = (project, actor, event, session, transition) =>
  ProjectActivity.create(
    [
      {
        workspaceId: project.workspaceId,
        projectId: project._id,
        actorId: actor.userId,
        event,
        ...transition,
      },
    ],
    { session },
  );
export async function createProject(workspaceId, actor, fields, session) {
  const policy = (await Workspace.findById(workspaceId).session(session))?.policy;
  check(admin(actor));
  const {
    name,
    key = name.normalize("NFKC").toLowerCase(),
    description = "",
    priority = policy?.priority ?? "normal",
    status = "active",
    visibility = policy?.visibility ?? "private",
    startAt = null,
    dueAt = null,
    folderId = null,
  } = fields;
  check(!startAt || !dueAt || startAt <= dueAt, "INVALID_REQUEST");
  if (folderId)
    check(
      await Folder.exists({ _id: folderId, workspaceId, projectId: null }).session(session),
      "NOT_FOUND",
    );
  check(!(await Project.exists({ workspaceId, key }).session(session)), "CONFLICT");
  const [project] = await Project.create(
    [
      {
        workspaceId,
        name,
        key,
        description,
        priority,
        status,
        visibility,
        startAt,
        dueAt,
        folderId,
        leadId: actor.userId,
        generation: generation(actor),
        createdBy: actor.userId,
      },
    ],
    { session },
  );
  await ProjectMembership.create(
    [
      {
        workspaceId,
        projectId: project._id,
        userId: actor.userId,
        generation: generation(actor),
        role: "lead",
        joinedAt: new Date(),
      },
    ],
    { session },
  );
  await syncProject(project, session);
  await record(project, actor, "created", session);
  if (project.visibility === "workspace")
    await enqueue(session, "project.updated", workspaceId, "workspace");
  else await enqueue(session, "project.updated", workspaceId, "user", actor.userId);
  return project;
}
export function progress(completed, total) {
  return total > 0 ? Math.round((100 * completed) / total) : null;
}
export async function projectDetail(workspaceId, userId, projectId) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const { project, role } = await projectAccess(workspaceId, actor, projectId, null);
  const scope = { workspaceId, projectId };
  const grants = await ProjectMembership.find(scope).lean();
  const byUser = new Map(grants.map((g) => [String(g.userId), g]));
  const active = await Membership.find({
    workspaceId,
    status: "active",
    ...(role !== "lead" && { userId: { $in: [project.leadId, ...grants.map((g) => g.userId)] } }),
  })
    .select("userId generation role")
    .lean();
  const members = active.filter(
    (m) =>
      (String(m.userId) === String(project.leadId) && m.generation === project.generation) ||
      (byUser.has(String(m.userId)) && byUser.get(String(m.userId)).generation === m.generation),
  );
  const candidates = role === "lead" ? active : members;
  const users = await User.find({ _id: { $in: candidates.map((m) => m.userId) }, status: "active" })
    .select("displayName")
    .lean();
  const names = new Map(users.map((u) => [String(u._id), u.displayName]));
  const people = candidates
    .filter((m) => names.has(String(m.userId)))
    .map((m) => ({
      id: m.userId,
      name: names.get(String(m.userId)),
    }));
  return JSON.parse(
    JSON.stringify({
      project,
      ...(await projectTasks(scope)),
      userId,
      role,
      taskReadOnly: actor.role === "viewer",
      people,
      members: members.map((m) => ({
        userId: m.userId,
        taskReadOnly: m.role === "viewer",
        role:
          String(m.userId) === String(project.leadId) && m.generation === project.generation
            ? "lead"
            : byUser.get(String(m.userId))?.role,
        joinedAt: byUser.get(String(m.userId))?.joinedAt ?? project.createdAt,
      })),
      folders: await Folder.find(scope).lean(),
      sprints: await Sprint.find(scope).sort({ start: -1, createdAt: -1 }).lean(),
      milestones: await Milestone.find(scope).sort({ dueAt: 1 }).lean(),
      activity: await ProjectActivity.find(scope).sort({ createdAt: -1 }).limit(100).lean(),
    }),
  );
}
export async function workspaceFolders(workspaceId, userId) {
  await membership(workspaceId, userId);
  return JSON.parse(JSON.stringify(await Folder.find({ workspaceId, projectId: null }).lean()));
}
async function saveFolder(workspaceId, actor, command, session) {
  const { projectId, folderId, parentId, name } = command;
  const scope = { workspaceId, projectId };
  if (projectId) {
    const access = await projectAccess(workspaceId, actor, projectId, session);
    check(access.role === "lead" && !access.project.archivedAt);
  } else check(admin(actor));
  let ancestor = parentId;
  const visited = new Set();
  while (ancestor) {
    check(
      String(ancestor) !== String(folderId) && !visited.has(String(ancestor)),
      "INVALID_REQUEST",
    );
    visited.add(String(ancestor));
    const parent = await Folder.findOne({ ...scope, _id: ancestor }).session(session);
    check(parent, "NOT_FOUND");
    ancestor = parent.parentId;
  }
  const nameKey = name.normalize("NFKC").toLowerCase();
  check(
    !(await Folder.exists({
      ...scope,
      parentId,
      nameKey,
      ...(folderId ? { _id: { $ne: folderId } } : {}),
    }).session(session)),
    "CONFLICT",
  );
  if (folderId)
    check(
      await Folder.findOneAndUpdate(
        { ...scope, _id: folderId },
        { $set: { name, nameKey, parentId } },
        { session },
      ),
      "NOT_FOUND",
    );
  else await Folder.create([{ ...scope, parentId, name, nameKey }], { session });
  if (projectId) {
    await record({ _id: projectId, workspaceId }, actor, "folder updated", session);
    await enqueue(session, "project.updated", workspaceId, "project", projectId);
  }
}
export async function executeProject(workspaceId, userId, command) {
  await prepare();
  return mongoose.connection.transaction(async (session) => {
    check(
      await Workspace.findOneAndUpdate(
        { _id: workspaceId },
        { $inc: { revision: 1 } },
        { session },
      ),
      "NOT_FOUND",
    );
    const actor = await membership(workspaceId, userId, session);
    if (command.action === "create") {
      const project = await createProject(workspaceId, actor, command, session);
      return { id: project.id };
    }
    if (command.action === "folder") {
      await saveFolder(workspaceId, actor, command, session);
      return { accepted: true };
    }
    const { project, role } = await projectAccess(workspaceId, actor, command.projectId, session);
    check(role === "lead");
    const scope = { workspaceId, projectId: project._id };
    if (command.action === "restore" || command.action === "archive") {
      check(project.version === command.version, "CONFLICT");
      check(command.action === "restore" ? !!project.archivedAt : !project.archivedAt, "CONFLICT");
      project.archivedAt = command.action === "archive" ? new Date() : null;
    } else {
      check(!project.archivedAt, "CONFLICT");
      if (command.action.startsWith("sprint-")) await planSprint(project, actor, command, session);
      else if (command.action === "edit") {
        check(project.version === command.version, "CONFLICT");
        check(
          !command.startAt || !command.dueAt || command.startAt <= command.dueAt,
          "INVALID_REQUEST",
        );
        check(
          !(await Project.exists({
            workspaceId,
            key: command.key,
            _id: { $ne: project._id },
          }).session(session)),
          "CONFLICT",
        );
        if (command.folderId)
          check(
            await Folder.exists({ workspaceId, projectId: null, _id: command.folderId }).session(
              session,
            ),
            "NOT_FOUND",
          );
        const manager = await membership(workspaceId, command.managerId, session);
        check(manager.role !== "viewer");
        if (String(manager.userId) !== String(project.leadId)) {
          await ProjectMembership.updateOne(
            { ...scope, userId: project.leadId },
            {
              $set: { role: "contributor", generation: project.generation },
              $setOnInsert: { joinedAt: project.createdAt },
            },
            { upsert: true, session },
          );
          await ProjectMembership.updateOne(
            { ...scope, userId: manager.userId },
            {
              $set: { role: "lead", generation: generation(manager) },
              $setOnInsert: { joinedAt: new Date() },
            },
            { upsert: true, session },
          );
          await notify(session, workspaceId, [manager.userId], {
            eventKey: "lead:" + project.id + ":" + project.version,
            type: "project",
            title: "You are now project manager",
            projectId: project._id,
          });
          project.leadId = manager.userId;
          project.generation = generation(manager);
        }
        for (const key of [
          "name",
          "key",
          "description",
          "startAt",
          "dueAt",
          "priority",
          "status",
          "visibility",
          "folderId",
        ])
          project[key] = command[key];
      } else if (command.action === "member") {
        check(String(project.leadId) !== command.userId);
        const target = await membership(workspaceId, command.userId, session);
        const filter = { ...scope, userId: target.userId };
        if (command.role === "remove") await ProjectMembership.deleteOne(filter, { session });
        else
          await ProjectMembership.updateOne(
            filter,
            {
              $set: { role: command.role, generation: generation(target) },
              $setOnInsert: { joinedAt: new Date() },
            },
            { upsert: true, session },
          );
      } else if (command.action === "milestone") {
        const fields = {
          name: command.name,
          dueAt: command.dueAt,
          completedAt: command.complete ? new Date() : null,
        };
        if (command.milestoneId)
          check(
            await Milestone.findOneAndUpdate(
              { ...scope, _id: command.milestoneId },
              { $set: fields },
              { session },
            ),
            "NOT_FOUND",
          );
        else await Milestone.create([{ ...scope, ...fields }], { session });
      }
    }
    await enqueue(session, "project.updated", workspaceId, "project", project._id);
    if (command.action === "member")
      await enqueue(session, "project.updated", workspaceId, "user", command.userId);
    if (command.action === "edit" && project.isModified("leadId"))
      await enqueue(session, "project.updated", workspaceId, "user", project.leadId);
    if (
      project.visibility === "workspace" &&
      (project.isModified("visibility") || command.action === "restore")
    )
      await enqueue(session, "project.updated", workspaceId, "workspace");
    project.version++;
    await project.save({ session });
    if (command.action === "member" && command.role !== "remove")
      await notify(session, workspaceId, [command.userId], {
        eventKey: "project:" + project.id + ":" + project.version,
        type: "project",
        title: "Project access updated",
        projectId: project._id,
      });
    if (["edit", "member", "archive", "restore"].includes(command.action))
      await syncProject(project, session);
    await record(project, actor, command.action, session);
    await AuditLog.create(
      [{ workspaceId, actorId: userId, event: "project." + command.action, targetId: project._id }],
      { session },
    );
    return { accepted: true };
  });
}
