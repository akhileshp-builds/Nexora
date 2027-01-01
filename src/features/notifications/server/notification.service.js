import "server-only";
import mongoose from "mongoose";
import { Membership, Workspace, prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership, projectAccess } from "../../projects/server/project.service.js";
import { authorized } from "../../chat/server/chat.service.js";
import { User } from "../../identity/server/models/user.model.js";
import { Task } from "../../tasks/server/task.model.js";
import { WorkSession } from "../../time/server/work-session.model.js";
import { ApiError } from "../../../server/http/errors.js";
import { Notification, Announcement, NotificationPreference } from "./notification.model.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
import { notify } from "./notify.js";
const admin = (a) => ["owner", "admin"].includes(a.role);
export async function visible(actor, n) {
  try {
    if (n.projectId) await projectAccess(actor.workspaceId, actor, n.projectId, null);
    if (n.conversationId)
      await authorized(
        actor,
        n.conversationId,
        null,
        n.type === "contact" ? ["accepted", "pending"] : ["accepted"],
      );
    if (n.announcementId)
      return !!(await Announcement.exists({
        _id: n.announcementId,
        workspaceId: actor.workspaceId,
        publishedAt: { $ne: null },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      }));
    return true;
  } catch (e) {
    if (e instanceof ApiError) return false;
    throw e;
  }
}
export async function listNotifications(workspaceId, userId) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const rows = await Notification.find({ workspaceId, userId, generation: actor.generation })
    .sort({ createdAt: -1 })
    .lean();
  const items = [];
  for (const row of rows) if (await visible(actor, row)) items.push(row);
  const news = await Announcement.find({
    workspaceId,
    ...(admin(actor)
      ? {}
      : {
          publishedAt: { $ne: null },
          _id: { $in: items.map((i) => i.announcementId).filter(Boolean) },
          expiresAt: { $not: { $lte: new Date() } },
        }),
  })
    .select(admin(actor) ? "" : "-audience")
    .sort({ pinned: -1, publishAt: -1 })
    .lean();
  if (admin(actor)) {
    const counts = await Notification.aggregate([
      { $match: { workspaceId: actor.workspaceId, type: "news", acknowledgedAt: { $ne: null } } },
      { $group: { _id: "$announcementId", count: { $sum: 1 } } },
    ]);
    for (const item of news)
      item.acknowledgements = counts.find((c) => String(c._id) === String(item._id))?.count ?? 0;
  }
  const members = admin(actor)
    ? await Membership.find({ workspaceId, status: "active" }).select("userId role").lean()
    : [];
  const users = await User.find({ _id: { $in: members.map((m) => m.userId) } })
    .select("displayName")
    .lean();
  return {
    items,
    pushKey:
      process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT
        ? process.env.VAPID_PUBLIC_KEY
        : undefined,
    news,
    admin: admin(actor),
    members: members.map((m) => ({
      ...m,
      name: users.find((u) => String(u._id) === String(m.userId))?.displayName,
    })),
    preferences: await NotificationPreference.findOne({ workspaceId, userId }).lean(),
  };
}
export async function writeNotification(workspaceId, userId, c) {
  await prepare();
  return mongoose.connection.transaction(async (session) => {
    const actor = await membership(workspaceId, userId, session);
    await Workspace.updateOne({ _id: workspaceId }, { $inc: { revision: 1 } }, { session });
    const scope = { workspaceId, userId, generation: actor.generation };
    if (c.action === "acknowledge") {
      const row = await Notification.findOne({ ...scope, _id: c.id, type: "news" }).session(
        session,
      );
      if (
        !row ||
        !(await Announcement.exists({
          _id: row.announcementId,
          workspaceId,
          publishedAt: { $ne: null },
          $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
        }).session(session))
      )
        throw new ApiError("NOT_FOUND");
      row.acknowledgedAt ??= new Date();
      row.readAt ??= row.acknowledgedAt;
      await row.save({ session });
    } else if (c.action === "read")
      await Notification.updateOne(
        { ...scope, _id: c.id, readAt: null },
        { $set: { readAt: new Date() } },
        { session },
      );
    else if (c.action === "all")
      await Notification.updateMany(
        { ...scope, readAt: null },
        { $set: { readAt: new Date() } },
        { session },
      );
    else if (c.action === "preferences")
      await NotificationPreference.updateOne(
        { workspaceId, userId },
        {
          $set: {
            sound: c.sound,
            browser: c.browser,
            subscription: c.browser ? (c.subscription ?? null) : null,
            disabled: c.disabled,
          },
        },
        { upsert: true, session },
      );
    else {
      if (!admin(actor)) throw new ApiError("FORBIDDEN");
      if (
        c.audience.length &&
        (await Membership.countDocuments({
          workspaceId,
          status: "active",
          userId: { $in: c.audience },
        }).session(session)) !== c.audience.length
      )
        throw new ApiError("INVALID_REQUEST");
      const fields = { ...c };
      delete fields.action;
      await Announcement.create([{ ...fields, workspaceId, author: userId }], { session });
    }
    if (c.action !== "announce")
      await enqueue(session, "notification.created", workspaceId, "user", userId);
    return {};
  });
}
export async function scheduledNotifications(workspaceId) {
  await prepare();
  const now = new Date();
  const announcements = await Announcement.find({
    ...(workspaceId ? { workspaceId } : {}),
    publishedAt: null,
    publishAt: { $lte: now },
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
  }).limit(50);
  for (const item of announcements)
    await mongoose.connection.transaction(async (session) => {
      const row = await Announcement.findOneAndUpdate(
        { _id: item._id, publishedAt: null },
        { $set: { publishedAt: now } },
        { session, returnDocument: "after" },
      );
      if (!row) return;
      const recipients = await Membership.distinct("userId", {
        workspaceId: row.workspaceId,
        status: "active",
        ...(row.audience.length ? { userId: { $in: row.audience } } : {}),
      }).session(session);
      await notify(session, row.workspaceId, recipients, {
        eventKey: "news:" + row.id,
        type: "news",
        title: row.title,
        announcementId: row._id,
      });
    });
  if (workspaceId) return;
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(+now + 86400000).toISOString().slice(0, 10);
  const tasks = Task.find({
    $or: [
      { due: { $gt: "", $lte: tomorrow }, assignee: { $ne: null } },
      { reviewDate: { $gte: today, $lte: tomorrow }, reviewer: { $ne: null } },
    ],
    status: { $ne: "Done" },
  }).cursor();
  for await (const candidate of tasks)
    await mongoose.connection.transaction(async (session) => {
      const t = await Task.findOne({
        _id: candidate._id,
        workspaceId: candidate.workspaceId,
        status: { $ne: "Done" },
      }).session(session);
      if (!t) return;
      async function remind(userId, review) {
        const actor = await Membership.findOne({
          workspaceId: t.workspaceId,
          userId,
          status: "active",
        }).session(session);
        if (!actor) return;
        try {
          const { project } = await projectAccess(t.workspaceId, actor, t.projectId, session);
          if (project.archivedAt) return;
        } catch (e) {
          if (e instanceof ApiError) return;
          throw e;
        }
        if (review)
          return notify(session, t.workspaceId, [userId], {
            eventKey: "review-date:" + t.id + ":" + t.reviewDate,
            type: "deadline",
            title: "Upcoming review",
            projectId: t.projectId,
            taskId: t._id,
          });
        const overdue = t.due < today;
        await notify(session, t.workspaceId, [t.assignee], {
          eventKey: "deadline:" + t.id + ":" + t.due + ":" + overdue,
          type: "deadline",
          title: overdue ? "Task overdue" : "Upcoming deadline",
          projectId: t.projectId,
          taskId: t._id,
        });
      }
      if (t.due && t.due <= tomorrow && t.assignee) await remind(t.assignee, false);
      if (t.reviewDate >= today && t.reviewDate <= tomorrow && t.reviewer)
        await remind(t.reviewer, true);
    });
  for await (const t of WorkSession.find({
    open: true,
    checkInAt: { $lte: new Date(+now - 1 * 3600000) },
  }).cursor()) {
    const hours =
      (await Workspace.findById(t.workspaceId).select("policy"))?.policy?.reminderHours ?? 12;
    if (+now - t.checkInAt < hours * 3600000) continue;
    await mongoose.connection.transaction((session) =>
      notify(session, t.workspaceId, [t.userId], {
        eventKey: "checkout:" + t.id,
        type: "time",
        title: "Work session still open",
      }),
    );
  }
}
