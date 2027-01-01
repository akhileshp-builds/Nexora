import "server-only";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { Membership, Workspace, prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership } from "../../projects/server/project.service.js";
import { User } from "../../identity/server/models/user.model.js";
import { ConversationGrant } from "../../realtime/server/outbox.model.js";
import { notify as notifyUsers } from "../../notifications/server/notify.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
import { ApiError } from "../../../server/http/errors.js";
import { Project } from "../../projects/server/project.model.js";
import { ProjectMembership } from "../../projects/server/project-access.model.js";
import { createGroup, manageGroup, syncProject } from "./rooms.js";
import { taskInTransaction } from "../../tasks/server/task.service.js";
import { taskCommands } from "../../tasks/schemas/task.schema.js";
import { Direct, Message, Pulse, ChatFile } from "./chat.model.js";
const check = (ok, code = "NOT_FOUND") => {
  if (!ok) throw new ApiError(code);
};
const mine = (row, id) => row.people.find((p) => String(p.userId) === id);
const other = (row, id) => row.people.find((p) => String(p.userId) !== id);
export const audience = (workspaceId, actor) => ({
  workspaceId,
  people: { $elemMatch: { userId: actor.userId, generation: actor.generation } },
});
const scope = (row) => ({ workspaceId: row.workspaceId, conversationId: row._id });
function publicMessage(m) {
  return {
    seq: m.seq,
    senderId: m.senderId,
    clientId: m.clientId,
    body: m.body,
    createdAt: m.createdAt,
    replyTo: m.replyTo,
    mentions: m.mentions,
    attachment: m.attachment,
    pinned: m.pinned,
    deletedAt: m.deletedAt,
    editedAt: m.editedAt,
    reactions: m.reactions,
    version: m.version,
  };
}
export const baseline = (row, id) => mine(row, String(id))?.baseline ?? row.baseline;
export async function authorized(actor, id, session, states = ["accepted"]) {
  const row = await Direct.findOne({
    ...audience(actor.workspaceId, actor),
    _id: id,
    state: { $in: states },
  }).session(session);
  check(row);
  if (row.kind === "project") {
    check(
      await Project.exists({
        _id: row.projectId,
        workspaceId: row.workspaceId,
        archivedAt: null,
      }).session(session),
    );
    check(
      await ProjectMembership.exists({
        workspaceId: row.workspaceId,
        projectId: row.projectId,
        userId: actor.userId,
        generation: actor.generation,
      }).session(session),
    );
  }
  if (row.kind) return row;
  const peer = other(row, String(actor.userId));
  check(
    await Membership.exists({
      workspaceId: actor.workspaceId,
      userId: peer.userId,
      status: "active",
      generation: peer.generation,
    }).session(session),
  );
  check(await User.exists({ _id: peer.userId, status: "active" }).session(session));
  return row;
}
async function request(actor, email, session) {
  const { workspaceId, userId } = actor;
  const user = await User.findOne({ emailKey: email, status: "active" })
    .select("_id")
    .session(session);
  if (!user || user.id === String(userId)) return;
  const peer = await Membership.findOne({
    workspaceId,
    userId: user._id,
    status: "active",
  }).session(session);
  if (!peer) return;
  const pair = [String(userId), user.id].sort().join(":");
  let row = await Direct.findOne({ workspaceId, pair }).session(session);
  if (row && row.state !== "closed") return;
  if (!row) row = new Direct({ workspaceId, pair });
  else row.version++;
  row.people = [actor, peer].map((m) => ({
    userId: m.userId,
    generation: m.generation,
    read: row.lastSeq,
    delivered: row.lastSeq,
  }));
  row.baseline = row.lastSeq;
  row.state = "pending";
  row.requester = userId;
  row.requestEmail = email;
  await row.save({ session });
  await enqueue(session, "contact.requested", workspaceId, "user", user._id);
  await notifyUsers(session, workspaceId, [user._id], {
    eventKey: "contact:" + row.id + ":" + row.version,
    type: "contact",
    title: "Contact request",
    conversationId: row._id,
  });
}
async function decide(row, userId, c, session) {
  check(c.version === row.version, "CONFLICT");
  const outgoing = String(row.requester) === userId;
  if (c.action === "remove") check(row.state === "accepted");
  else
    check(row.state === "pending" && (c.action === "cancel" ? outgoing : !outgoing), "FORBIDDEN");
  const active = c.action === "accept";
  row.state = active ? "accepted" : "closed";
  row.version++;
  row.presenceId = active ? new mongoose.Types.ObjectId() : null;
  if (active)
    await notifyUsers(session, row.workspaceId, [row.requester], {
      eventKey: "accepted:" + row.id + ":" + row.version,
      type: "contact",
      title: "Contact request accepted",
      conversationId: row._id,
    });
  row.requestEmail = undefined;
  await row.save({ session });
  for (const p of row.people) {
    await ConversationGrant.updateOne(
      { ...scope(row), userId: p.userId },
      { $set: { active, generation: p.generation, presenceId: row.presenceId } },
      { session, upsert: true },
    );
    await enqueue(session, "contact.updated", row.workspaceId, "user", p.userId);
  }
}
export async function chatWrite(workspaceId, userId, c) {
  await prepare();
  if (c.action === "pulse") {
    const actor = await membership(workspaceId, userId);
    if (c.typing) await authorized(actor, c.typing, null);
    await Pulse.updateOne(
      { workspaceId, userId },
      {
        $set: {
          generation: actor.generation,
          status: c.status,
          lastSeen: new Date(),
          typing: c.typing,
          typingUntil: new Date(Date.now() + 5000),
        },
      },
      { upsert: true },
    );
    return {};
  }
  return mongoose.connection.transaction(async (session) => {
    check(
      await Workspace.findOneAndUpdate(
        { _id: workspaceId },
        { $inc: { revision: 1 } },
        { session },
      ),
    );
    const actor = await membership(workspaceId, userId, session);
    if (c.action === "request") {
      await request(actor, c.email, session);
      return { accepted: true };
    }
    if (c.action === "group") return createGroup(actor, c, session);
    if (c.action === "project") {
      const project = await Project.findOne({
        workspaceId,
        _id: c.projectId,
        archivedAt: null,
      }).session(session);
      check(
        project &&
          (await ProjectMembership.exists({
            workspaceId,
            userId,
            projectId: c.projectId,
            generation: actor.generation,
          }).session(session)),
      );
      const channel = await syncProject(project, session);
      return { id: channel.id };
    }
    const decision = ["accept", "reject", "cancel", "remove"].includes(c.action);
    const row = await authorized(
      actor,
      c.conversationId,
      session,
      decision ? ["accepted", "pending"] : ["accepted"],
    );
    if (decision) {
      check(!row.kind);
      await decide(row, userId, c, session);
      return {};
    }
    const me = mine(row, userId);
    const floor = baseline(row, userId);
    if (["add", "kick", "transfer", "promote", "demote", "leave", "profile"].includes(c.action))
      return manageGroup(row, actor, c, session);
    if (row.kind === "project" && (me.role === "viewer" || actor.role === "viewer"))
      check(["preference", "receipt"].includes(c.action), "FORBIDDEN");
    const notify = (type) => enqueue(session, type, workspaceId, "conversation", row._id);
    if (c.action === "preference") {
      me[c.key] = c.value;
      await row.save({ session });
      return {};
    }
    if (c.action === "send") {
      const key = { ...scope(row), senderId: userId, clientId: c.clientId };
      const digest = createHash("sha256")
        .update(
          JSON.stringify(
            c.mentions?.length || c.attachment
              ? [c.body, c.replyTo, c.mentions || [], c.attachment]
              : [c.body, c.replyTo],
          ),
        )
        .digest("hex");
      const previous = await Message.findOne(key).session(session);
      if (previous) {
        check(previous.seq > floor && previous.digest === digest, "CONFLICT");
        return publicMessage(previous);
      }
      if (c.replyTo)
        check(
          c.replyTo > floor &&
            (await Message.exists({ ...scope(row), seq: c.replyTo, deletedAt: null }).session(
              session,
            )),
        );
      if (c.mentions?.length) {
        const unique = new Set(c.mentions);
        check(
          unique.size === c.mentions.length &&
            !unique.has(userId) &&
            c.mentions.every((id) => mine(row, id)),
          "INVALID_REQUEST",
        );
        const eligible = await Membership.find({
          workspaceId,
          status: "active",
          userId: { $in: c.mentions },
        }).session(session);
        check(
          eligible.length === unique.size &&
            eligible.every((m) => mine(row, String(m.userId)).generation === m.generation),
        );
      }
      row.lastSeq++;
      if (c.attachment)
        check(
          await ChatFile.findOneAndUpdate(
            {
              ...scope(row),
              _id: c.attachment,
              uploader: userId,
              purpose: "attachment",
              seq: null,
              status: { $ne: "blocked" },
            },
            { $set: { seq: row.lastSeq } },
            { session },
          ),
        );
      await row.save({ session });
      const [msg] = await Message.create(
        [
          {
            ...key,
            seq: row.lastSeq,
            digest,
            body: c.body,
            replyTo: c.replyTo,
            mentions: c.mentions,
            attachment: c.attachment,
          },
        ],
        { session },
      );
      await notify("message.created");
      for (const p of row.people.filter((p) => String(p.userId) !== userId)) {
        const mentioned = c.mentions?.includes(String(p.userId));
        if (!p.muted || mentioned)
          await notifyUsers(session, workspaceId, [p.userId], {
            eventKey: "message:" + msg.id,
            type: mentioned ? "mention" : "message",
            title: mentioned
              ? "You were mentioned"
              : row.kind
                ? "New group message"
                : "New personal message",
            conversationId: row._id,
          });
      }
      return publicMessage(msg);
    }
    check(c.seq > floor && c.seq <= row.lastSeq, "INVALID_REQUEST");
    const msg = await Message.findOne({ ...scope(row), seq: c.seq }).session(session);
    check(msg);
    if (c.action === "receipt") {
      check(String(msg.senderId) !== userId, "FORBIDDEN");
      if (me.delivered < c.seq || (c.read && me.read < c.seq)) {
        me.delivered = Math.max(me.delivered, c.seq);
        if (c.read) me.read = Math.max(me.read, c.seq);
        await row.save({ session });
        const visible =
          (await User.findById(userId).select("preferences").session(session))?.preferences
            ?.receipts !== false;
        await notify(c.read && visible ? "message.read" : "message.updated");
      }
      return {};
    }
    check(!msg.deletedAt, "CONFLICT");
    if (c.action === "convert") {
      check(
        c.version === msg.version && !msg.converted.some((p) => String(p) === c.projectId),
        "CONFLICT",
      );
      check(row.kind !== "project" || String(row.projectId) === c.projectId, "FORBIDDEN");
      const command = taskCommands.parse({
        action: "create",
        projectId: c.projectId,
        fields: {
          title: c.title,
          description: msg.body,
          type: "Task",
          priority: "Medium",
          blocked: false,
          start: null,
          due: null,
          hours: null,
          labels: [],
          attachments: [],
          dependencies: [],
          parent: null,
          reviewer: null,
          assignee: null,
        },
      });
      const result = await taskInTransaction(workspaceId, userId, command, session);
      msg.converted.push(c.projectId);
      await msg.save({ session });
      return result;
    }
    if (c.action === "pin") {
      check(row.kind && ["owner", "admin"].includes(me.role), "FORBIDDEN");
      check(msg.version === c.version, "CONFLICT");
      msg.pinned = c.value;
      msg.version++;
    } else if (c.action === "react") {
      msg.reactions = msg.reactions.filter((r) => String(r.userId) !== userId);
      if (c.emoji) msg.reactions.push({ userId, emoji: c.emoji });
    } else {
      check(
        String(msg.senderId) === userId && Date.now() - msg.createdAt.getTime() <= 900000,
        "FORBIDDEN",
      );
      check(c.version === msg.version, "CONFLICT");
      if (c.action === "edit") {
        msg.body = c.body;
        msg.editedAt = new Date();
      } else {
        check(c.action === "delete", "INVALID_REQUEST");
        msg.deletedAt = new Date();
        msg.body = "";
        msg.reactions = [];
        msg.mentions = [];
        msg.pinned = false;
        msg.attachment = undefined;
        msg.replyTo = undefined;
      }
      msg.version++;
    }
    await msg.save({ session });
    await notify("message.updated");
    return publicMessage(msg);
  });
}

export async function history(workspaceId, userId, q) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const row = await authorized(actor, q.conversationId, null);
  const floor = baseline(row, userId);
  const query = { ...scope(row), seq: { $gt: floor, $lte: row.lastSeq } };
  if (q.before) query.seq.$lt = q.before;
  if (q.search) query.body = { $regex: RegExp.escape(q.search), $options: "i" };
  const messages = await Message.find(query).sort({ seq: -1 }).limit(31).lean();
  const more = messages.length > 30;
  if (more) messages.pop();
  const items = messages.reverse().map(publicMessage);
  const refs = await Message.find({
    ...scope(row),
    seq: { $gt: floor, $in: items.map((m) => m.replyTo).filter(Boolean) },
  })
    .select("body seq deletedAt")
    .lean();
  const files = await ChatFile.find({
    ...scope(row),
    _id: { $in: items.map((m) => m.attachment).filter(Boolean) },
    seq: { $gt: floor },
  })
    .select("status name size")
    .lean();
  const pinned = await Message.find({
    ...scope(row),
    seq: { $gt: floor },
    deletedAt: null,
    pinned: true,
  })
    .select("body seq version")
    .sort({ seq: -1 })
    .lean();
  const hidden = new Set(
    (
      await User.distinct("_id", {
        _id: { $in: row.people.map((p) => p.userId) },
        "preferences.receipts": false,
      })
    ).map(String),
  );
  const receipt = (p) => (hidden.has(String(p.userId)) ? 0 : p.read);
  return {
    pinned,
    receipts: row.kind
      ? row.people
          .filter((p) => String(p.userId) !== userId)
          .map((p) => ({
            userId: p.userId,
            read: receipt(p),
            delivered: p.delivered,
            baseline: p.baseline,
          }))
      : [],
    items: items.map((m) => ({
      ...m,
      file: files.find((f) => String(f._id) === String(m.attachment)),
      reply: refs.find((r) => r.seq === m.replyTo)?.body?.slice(0, 120),
    })),
    before: more ? items[0].seq : null,
    peer: row.kind
      ? {}
      : { read: receipt(other(row, userId)), delivered: other(row, userId).delivered },
  };
}

export async function contacts(workspaceId, userId) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const rows = await Direct.find({
    ...audience(workspaceId, actor),
    state: { $in: ["pending", "accepted"] },
  }).lean();
  const ids = rows.flatMap((r) => r.people.map((p) => p.userId));
  const [members, users, pulses] = await Promise.all([
    Membership.find({ workspaceId, userId: { $in: ids }, status: "active" }).lean(),
    User.find({ _id: { $in: ids }, status: "active" })
      .select("displayName preferences")
      .lean(),
    Pulse.find({ workspaceId, userId: { $in: ids } }).lean(),
  ]);
  const active = rows.filter(
    (row) => row.state === "accepted" && row.lastSeq > baseline(row, userId),
  );
  const [previews, counts] = active.length
    ? await Promise.all([
        Message.find({
          workspaceId,
          $or: active.map((r) => ({ conversationId: r._id, seq: r.lastSeq })),
        }).lean(),
        Message.aggregate([
          {
            $match: {
              workspaceId: actor.workspaceId,
              deletedAt: null,
              $or: active.map((r) => ({
                conversationId: r._id,
                senderId: { $ne: actor.userId },
                seq: { $gt: mine(r, userId).read, $lte: r.lastSeq },
              })),
            },
          },
          { $group: { _id: "$conversationId", count: { $sum: 1 } } },
        ]),
      ])
    : [[], []];
  const latestById = new Map(previews.map((m) => [String(m.conversationId), m]));
  const unreadById = new Map(counts.map((m) => [String(m._id), m.count]));
  const images = await ChatFile.find({
    workspaceId,
    purpose: "image",
    _id: { $in: rows.map((r) => r.image).filter(Boolean) },
  })
    .select("status")
    .lean();
  const result = [];
  for (const row of rows) {
    if (row.kind) {
      const me = mine(row, userId);
      const people = row.people.map((p) => {
        const member = members.find(
          (m) => String(m.userId) === String(p.userId) && m.generation === p.generation,
        );
        const name = member && users.find((u) => String(u._id) === String(p.userId))?.displayName;
        return { id: p.userId, name: name || "Unavailable", role: p.role, active: Boolean(name) };
      });
      const latest = latestById.get(String(row._id));
      result.push({
        id: row._id,
        kind: row.kind,
        projectId: row.projectId,
        name: row.name,
        description: row.description,
        image: row.image,
        imageStatus: images.find((i) => String(i._id) === String(row.image))?.status,
        state: "accepted",
        version: row.version,
        role: me.role,
        readOnly: row.kind === "project" && (actor.role === "viewer" || me.role === "viewer"),
        people,
        pinned: me.pinned,
        muted: me.muted,
        read: me.read,
        delivered: me.delivered,
        unread: unreadById.get(String(row._id)) || 0,
        latest: latest ? publicMessage(latest) : null,
      });
      continue;
    }
    const peer = other(row, userId),
      me = mine(row, userId),
      id = String(peer.userId);
    const user = users.find((u) => String(u._id) === id);
    if (!user || !members.some((m) => String(m.userId) === id && m.generation === peer.generation))
      continue;
    const base = { id: row._id, version: row.version, name: user.displayName };
    if (row.state === "pending") {
      const outgoing = String(row.requester) === userId;
      result.push({
        ...base,
        name: outgoing ? row.requestEmail : user.displayName,
        state: outgoing ? "outgoing" : "incoming",
      });
      continue;
    }
    const pulse =
      user.preferences?.presence !== false &&
      pulses.find((p) => String(p.userId) === id && p.generation === peer.generation);
    const latest = latestById.get(String(row._id));
    const unread = unreadById.get(String(row._id)) || 0;
    result.push({
      ...base,
      state: "accepted",
      peerId: id,
      presenceId: row.presenceId,
      pinned: me.pinned,
      muted: me.muted,
      unread,
      delivered: me.delivered,
      read: me.read,
      latest: latest ? publicMessage(latest) : null,
      status: pulse && Date.now() - pulse.lastSeen < 60000 ? pulse.status : "offline",
      lastSeen: user.preferences?.lastSeen === false ? null : pulse?.lastSeen,
      typingUntil:
        user.preferences?.typing !== false && String(pulse?.typing) === String(row._id)
          ? pulse.typingUntil
          : null,
    });
  }
  return result;
}
