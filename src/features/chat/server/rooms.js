import "server-only";

import { Membership } from "../../workspaces/server/models/workspace.model.js";
import { User } from "../../identity/server/models/user.model.js";
import { ProjectMembership } from "../../projects/server/project-access.model.js";
import { ConversationGrant } from "../../realtime/server/outbox.model.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
import { ApiError } from "../../../server/http/errors.js";
import { Direct, ChatFile } from "./chat.model.js";
const check = (ok, code = "FORBIDDEN") => {
  if (!ok) throw new ApiError(code);
};
const person = (row, id) => row.people.find((p) => String(p.userId) === String(id));
function join(row, m, role) {
  row.people.push({
    userId: m.userId,
    generation: m.generation,
    role,
    baseline: row.lastSeq,
    read: row.lastSeq,
    delivered: row.lastSeq,
  });
}
async function invite(row, actor, id, session) {
  const workspaceId = row.workspaceId;
  check(id !== String(actor.userId) && !person(row, id) && row.people.length < 100);
  const pair = [String(actor.userId), id].sort().join(":");
  const contact = await Direct.findOne({ workspaceId, pair, state: "accepted" }).session(session);
  const peer = await Membership.findOne({ workspaceId, userId: id, status: "active" }).session(
    session,
  );
  check(
    contact &&
      peer &&
      person(contact, id)?.generation === peer.generation &&
      person(contact, actor.userId)?.generation === actor.generation,
  );
  check(await User.exists({ _id: id, status: "active" }).session(session));
  join(row, peer, "member");
}
async function save(row, previous, session) {
  const workspaceId = row.workspaceId;
  row.version++;
  await row.save({ session });
  const removed = previous.filter((id) => !person(row, id));
  if (removed.length)
    await ConversationGrant.updateMany(
      { workspaceId, conversationId: row._id, userId: { $in: removed } },
      { $set: { active: false } },
      { session },
    );
  const added = row.people.filter((p) => !previous.includes(String(p.userId)));
  if (added.length)
    await ConversationGrant.bulkWrite(
      added.map((p) => ({
        updateOne: {
          filter: { workspaceId, conversationId: row._id, userId: p.userId },
          update: { $set: { generation: p.generation, active: true } },
          upsert: true,
        },
      })),
      { session },
    );
  for (const id of [...removed, ...added.map((p) => p.userId)])
    await enqueue(session, "contact.updated", workspaceId, "user", id);
  await enqueue(session, "message.updated", workspaceId, "conversation", row._id);
  return { id: row.id };
}
export async function createGroup(actor, c, session) {
  const row = new Direct({
    workspaceId: actor.workspaceId,
    kind: "group",
    pair: "group:" + crypto.randomUUID(),
    name: c.name,
    description: c.description,
    state: "accepted",
    version: 0,
  });
  join(row, actor, "owner");
  for (const id of c.members) await invite(row, actor, id, session);
  return save(row, [], session);
}
export async function manageGroup(row, actor, c, session) {
  check(row.kind === "group");
  check(row.version === c.version, "CONFLICT");
  const me = person(row, actor.userId),
    target = person(row, c.userId);
  const previous = row.people.map((p) => String(p.userId));
  const owner = me.role === "owner";
  if (c.action === "leave") {
    check(!owner);
    row.people = row.people.filter((p) => String(p.userId) !== String(actor.userId));
  } else {
    check(owner || me.role === "admin");
    if (c.action === "profile") {
      row.name = c.name;
      row.description = c.description;
      if (c.image !== undefined) {
        if (c.image)
          check(
            await ChatFile.exists({
              _id: c.image,
              workspaceId: row.workspaceId,
              conversationId: row._id,
              purpose: "image",
              uploader: actor.userId,
            }).session(session),
          );
        row.image = c.image;
      }
    } else if (c.action === "add") await invite(row, actor, c.userId, session);
    else {
      check(target && target !== me && target.role !== "owner");
      if (c.action === "kick") {
        check(owner || target.role === "member");
        row.people = row.people.filter((p) => String(p.userId) !== c.userId);
      } else {
        check(owner);
        if (c.action === "transfer") {
          check(
            await Membership.exists({
              workspaceId: row.workspaceId,
              userId: c.userId,
              status: "active",
              generation: target.generation,
            }).session(session),
          );
          me.role = "admin";
          target.role = "owner";
        } else target.role = c.action === "promote" ? "admin" : "member";
      }
    }
  }
  return save(row, previous, session);
}
export async function syncProject(project, session) {
  const { workspaceId } = project;
  const pair = "project:" + project.id;
  const row =
    (await Direct.findOne({ workspaceId, pair }).session(session)) ||
    new Direct({
      workspaceId,
      pair,
      kind: "project",
      projectId: project._id,
      state: "accepted",
      version: 0,
    });
  const previous = row.people.map((p) => String(p.userId));
  const grants = project.archivedAt
    ? []
    : await ProjectMembership.find({ workspaceId, projectId: project._id }).session(session);
  const members = await Membership.find({
    workspaceId,
    status: { $ne: "removed" },
    userId: { $in: grants.map((g) => g.userId) },
  }).session(session);
  const valid = grants.filter((g) =>
    members.some((m) => String(m.userId) === String(g.userId) && m.generation === g.generation),
  );
  const desired = new Map(valid.map((g) => [String(g.userId), g]));
  row.people = row.people.filter((p) => desired.get(String(p.userId))?.generation === p.generation);
  for (const grant of valid) {
    const role = { lead: "owner", contributor: "member", viewer: "viewer" }[grant.role];
    const p = person(row, grant.userId);
    if (p) p.role = role;
    else join(row, grant, role);
  }
  row.name = project.name;
  if (row.isNew || row.isModified()) await save(row, previous, session);
  return row;
}
export async function removeRoomMember(row, userId, session) {
  const previous = row.people.map((p) => String(p.userId));
  const owner = person(row, userId)?.role === "owner";
  row.people = row.people.filter((p) => String(p.userId) !== String(userId));
  if (row.kind === "group" && owner && row.people.length) {
    const successor = row.people.find((p) => p.role === "admin") || row.people[0];
    successor.role = "owner";
  }
  await save(row, previous, session);
}
