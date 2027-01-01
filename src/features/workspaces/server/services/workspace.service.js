import "server-only";
import { enqueue } from "../../../realtime/server/outbox.service.js";
import { revokeContacts } from "../../../chat/server/revoke.js";
import { notify } from "../../../notifications/server/notify.js";
import mongoose from "mongoose";
import { randomBytes, createHash } from "node:crypto";
import { Workspace, Membership, Invitation, AuditLog, prepare } from "../models/workspace.model.js";
import { User } from "../../../identity/server/models/user.model.js";
import { limit } from "../../../identity/server/services/account.service.js";
import { roles, canManage, canAssign } from "../../permissions.js";
import { ApiError } from "../../../../server/http/errors.js";
import { sendLink } from "../../../../server/integrations/mail.js";
import { taskCounts } from "../../../tasks/server/task.repository.js";
import {
  createProject,
  visibleProjects,
  progress,
} from "../../../projects/server/project.service.js";
function check(condition, code = "FORBIDDEN") {
  if (!condition) throw new ApiError(code);
}
function audit(workspaceId, actorId, event, target, session) {
  return AuditLog.create(
    [
      {
        workspaceId,
        actorId,
        event,
        targetId: target._id,
        role: target.role,
        permissions: target.permissions,
      },
    ],
    { session },
  );
}
async function account(userId, session) {
  const user = await User.findOne({ _id: userId, status: "active", verifiedAt: { $ne: null } })
    .select("emailKey workspaceId role")
    .session(session);
  check(user, "UNAUTHENTICATED");
  return user;
}
export async function requireMembership(workspaceId, userId, permission, session) {
  const member = await Membership.findOne({ workspaceId, userId, status: "active" }).session(
    session,
  );
  check(member, "NOT_FOUND");
  if (permission)
    check(roles[member.role]?.includes(permission) && member.permissions.includes(permission));
  return member;
}
export async function listSpaces(userId) {
  await prepare();
  const user = await account(userId);
  // Only Phase 03 users have a legacy workspace pointer.
  if (user.workspaceId && !(await Membership.exists({ workspaceId: user.workspaceId, userId }))) {
    await mongoose.connection.transaction(async (session) => {
      const scope = { workspaceId: user.workspaceId, userId };
      await Workspace.updateOne(
        { _id: user.workspaceId },
        { $setOnInsert: { name: "My workspace" } },
        { upsert: true, session },
      );
      const result = await Membership.updateOne(
        scope,
        {
          $setOnInsert: {
            ...scope,
            role: user.role,
            permissions: roles[user.role],
            status: "active",
          },
        },
        { upsert: true, session },
      );
      if (result.upsertedCount)
        await enqueue(session, "member.joined", user.workspaceId, "workspace");
      if (result.upsertedCount)
        await audit(
          user.workspaceId,
          userId,
          "import",
          { _id: result.upsertedId, role: user.role },
          session,
        );
    });
  }
  const ids = await Membership.distinct("workspaceId", { userId, status: "active" });
  const spaces = await Workspace.find({ _id: { $in: ids } })
    .select("name")
    .lean();
  const invites = await Invitation.find({
    emailKey: user.emailKey,
    status: "pending",
    expiresAt: { $gt: new Date() },
  })
    .select("workspaceId role version")
    .lean();
  const names = await Workspace.find({ _id: { $in: invites.map((i) => i.workspaceId) } }).select(
    "name",
  );
  const canCreate = !!(await Membership.exists({ userId, status: "active", role: "owner" }));
  return {
    spaces,
    canCreate,
    invites: invites.map((i) => ({
      ...i,
      name: names.find((w) => w.id === String(i.workspaceId))?.name,
    })),
  };
}
export async function createSpace(userId, name) {
  await prepare();
  return mongoose.connection.transaction(async (session) => {
    await account(userId, session);
    check(await Membership.exists({ userId, status: "active", role: "owner" }).session(session));
    const [space] = await Workspace.create([{ name }], { session });
    await Membership.create(
      [{ workspaceId: space._id, userId, role: "owner", permissions: roles.owner }],
      { session },
    );
    await enqueue(session, "member.joined", space._id, "workspace");
    await audit(space._id, userId, "create", space, session);
    return space.id;
  });
}
export async function dashboard(workspaceId, userId, view = "full") {
  await prepare();
  const actor = await requireMembership(workspaceId, userId);
  const space = await Workspace.findById(workspaceId).select("name revision");
  check(space, "NOT_FOUND");
  const allowed = (key) => actor.permissions.includes(key) && roles[actor.role].includes(key);
  const roster = ["team", "admin", "full"].includes(view);
  const members =
    !roster && view !== "time"
      ? []
      : allowed("directory")
        ? await Membership.find({ workspaceId, status: { $ne: "removed" } }).lean()
        : [actor.toObject()];
  const users = members.length
    ? await User.find({ _id: { $in: members.map((m) => m.userId) } })
        .select(roster ? "displayName emailKey" : "displayName")
        .lean()
    : [];
  const directory = new Map(users.map((u) => [String(u._id), u]));
  const team = members.map((m) => ({
    ...m,
    name: directory.get(String(m.userId))?.displayName,
    email: directory.get(String(m.userId))?.emailKey,
  }));
  const invitations =
    roster && allowed("invite")
      ? await Invitation.find({ workspaceId, status: "pending" }).select("-digest").lean()
      : [];
  const logs =
    roster && allowed("audit")
      ? await AuditLog.find({ workspaceId }).sort({ createdAt: -1 }).limit(30).lean()
      : [];
  const projection = ["full", "projects"].includes(view)
    ? null
    : view === "dashboard"
      ? "name status archivedAt dueAt"
      : "name archivedAt";
  const projects = await visibleProjects(workspaceId, actor, null, projection);
  if (projects.length && ["full", "dashboard", "projects"].includes(view)) {
    const counts = await taskCounts(workspaceId, projects);
    for (const p of projects) {
      p.counts = counts.get(String(p._id));
      p.progress = progress(p.counts.Done || 0, p.counts.total);
    }
  }
  return JSON.parse(
    JSON.stringify({ space, actor, team, projects, invitations, logs, asOf: Date.now() }),
  );
}
async function grant(workspaceId, user, command, session) {
  const invitation = await Invitation.findOne({
    _id: command.id,
    workspaceId,
    emailKey: user.emailKey,
    status: "pending",
    version: command.version,
    expiresAt: { $gt: new Date() },
  }).session(session);
  check(invitation, "INVALID_LINK");
  const inviter = await requireMembership(workspaceId, invitation.inviterId, "invite", session);
  check(canAssign(inviter, invitation.role, invitation.permissions));
  const scope = { workspaceId, userId: user._id };
  const previous = await Membership.findOne(scope).session(session);
  check(!previous || previous.status === "removed", "CONFLICT");
  const member = await Membership.findOneAndUpdate(
    scope,
    {
      $set: {
        joinedAt: new Date(),
        role: invitation.role,
        permissions: invitation.permissions,
        status: "active",
      },
      $inc: { version: 1 },
    },
    { session, upsert: true, returnDocument: "after" },
  );
  await enqueue(session, "member.joined", workspaceId, "workspace");
  const audience = await Membership.distinct("userId", {
    workspaceId,
    status: "active",
    role: { $in: ["owner", "admin"] },
  }).session(session);
  await notify(session, workspaceId, audience, {
    eventKey: "join:" + invitation.id,
    type: "member",
    title: "New workspace member joined",
  });
  invitation.status = "accepted";
  await invitation.save({ session });
  return member;
}
async function issue(workspaceId, actor, input, session) {
  check(canAssign(actor, input.role, input.permissions) && input.role !== "owner");
  const emailKey = input.email;
  const user = await User.findOne({ emailKey }).select("_id workspaceId").session(session);
  if (user) {
    const existing = await Membership.findOne({ workspaceId, userId: user._id }).session(session);
    check(
      existing ? existing.status === "removed" : String(user.workspaceId) !== String(workspaceId),
      "CONFLICT",
    );
  }
  const scope = { workspaceId, emailKey, status: "pending" };
  await Invitation.updateMany(
    { ...scope, expiresAt: { $lte: new Date() } },
    { $set: { status: "expired" } },
    { session },
  );
  check(!(await Invitation.exists(scope).session(session)), "CONFLICT");
  const token = randomBytes(32).toString("base64url");
  const [record] = await Invitation.create(
    [
      {
        ...scope,
        inviterId: actor.userId,
        role: input.role,
        permissions: input.permissions,
        digest: createHash("sha256").update(token).digest("hex"),
        expiresAt: new Date(
          Date.now() +
            ((await Workspace.findById(workspaceId).session(session)).policy?.inviteDays ?? 7) *
              86400000,
        ),
      },
    ],
    { session },
  );
  return { record, token };
}
export async function execute(workspaceId, userId, command) {
  await prepare();
  const { action } = command;
  if (["invite", "resend"].includes(action))
    check(await limit("send:" + userId, 20, 60), "RATE_LIMITED");
  const delivery = await mongoose.connection.transaction(async (session) => {
    const user = await account(userId, session);
    // Serialize roster writes and retry against fresh permissions after conflicts.
    const space = await Workspace.findOneAndUpdate(
      { _id: workspaceId },
      { $inc: { revision: 1 } },
      { session },
    );
    check(space, "NOT_FOUND");
    if (action === "accept") {
      const member = await grant(workspaceId, user, command, session);
      await audit(workspaceId, userId, action, member, session);
      return;
    }
    const permission = { restore: "suspend", cancel: "invite", resend: "invite" }[action] ?? action;
    const actor = await requireMembership(
      workspaceId,
      userId,
      action === "project" ? null : permission,
      session,
    );
    if (action === "project") {
      const project = await createProject(workspaceId, actor, command, session);
      await audit(workspaceId, userId, action, project, session);
      return;
    }
    let target, mail;
    if (action === "rename") {
      check(space.revision === command.revision, "CONFLICT");
      await Workspace.updateOne(
        { _id: workspaceId },
        { $set: { name: command.name } },
        { session },
      );
      target = space;
    } else if (["invite", "cancel", "resend"].includes(action)) {
      let input = command;
      if (action !== "invite") {
        target = await Invitation.findOne({
          _id: command.id,
          workspaceId,
          status: "pending",
          version: command.version,
        }).session(session);
        check(target, "CONFLICT");
        check(canAssign(actor, target.role, target.permissions));
        target.status = "cancelled";
        await target.save({ session });

        input = { email: target.emailKey, role: target.role, permissions: target.permissions };
      }
      if (action !== "cancel") {
        mail = await issue(workspaceId, actor, input, session);
        target = mail.record;
      }
    } else {
      target = await Membership.findOne({
        _id: command.id,
        workspaceId,
        version: command.version,
        status: { $ne: "removed" },
      }).session(session);
      check(target, "CONFLICT");
      check(canManage(actor, target));
      if (target.role === "owner" && target.status === "active" && command.role !== "owner") {
        check(
          (await Membership.countDocuments({
            workspaceId,
            status: "active",
            role: "owner",
          }).session(session)) > 1,
          "CONFLICT",
        );
      }
      if (action === "edit") {
        check(canAssign(actor, command.role, command.permissions));
        target.role = command.role;
        target.permissions = command.permissions;
      } else {
        check(
          action === "remove" || target.status === (action === "restore" ? "suspended" : "active"),
          "CONFLICT",
        );
        target.status = { restore: "active", suspend: "suspended", remove: "removed" }[action];
      }
      if (action === "remove") {
        await revokeContacts(workspaceId, target.userId, session);
        target.generation++;
      }
      target.version++;
      await target.save({ session });
      if (action === "edit")
        await notify(session, workspaceId, [target.userId], {
          eventKey: "permission:" + target.id + ":" + target.version,
          type: "permission",
          title: "Workspace permissions updated",
        });
      await Invitation.updateMany(
        { workspaceId, inviterId: target.userId, status: "pending" },
        { $set: { status: "cancelled" } },
        { session },
      );
    }
    await audit(workspaceId, userId, action, target, session);
    return mail;
  });
  if (delivery) {
    try {
      await sendLink(delivery.record.emailKey, "workspace", delivery.token);
    } catch {
      throw new ApiError("DELIVERY_FAILED");
    }
  }
  return { accepted: true };
}
