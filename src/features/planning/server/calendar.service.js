import "server-only";
import mongoose from "mongoose";
import { DateTime } from "luxon";
import { prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership, visibleProjects } from "../../projects/server/project.service.js";
import { Milestone } from "../../projects/server/project-access.model.js";
import { Announcement, Notification } from "../../notifications/server/notification.model.js";
import { Task } from "../../tasks/server/task.model.js";
import { windowFor } from "../../reports/server/scope.js";
import { Sprint } from "./sprint.model.js";
export async function calendar(workspaceId, userId, q) {
  await prepare();
  const now = new Date();
  const { start, end } = windowFor(q, now);
  return mongoose.connection.transaction(
    async (session) => {
      const actor = await membership(workspaceId, userId, session);
      const projects = (await visibleProjects(workspaceId, actor, session)).filter(
        (p) => !p.archivedAt,
      );
      const scope = { workspaceId, projectId: { $in: projects.map((p) => p._id) } };
      const names = new Map(projects.map((p) => [String(p._id), p.name]));
      const items = [];
      function add(date, kind, title, projectId, taskId, newsId) {
        if (date && date >= q.from && date <= q.to)
          items.push({
            date,
            kind,
            title,
            projectId,
            project: names.get(String(projectId)),
            taskId,
            newsId,
          });
      }
      for (const p of projects) {
        add(p.startAt?.toISOString().slice(0, 10), "Start", p.name, p._id);
        add(p.dueAt?.toISOString().slice(0, 10), "End", p.name, p._id);
      }
      const days = { $gte: q.from, $lte: q.to };
      for (const t of await Task.find({ ...scope, $or: [{ due: days }, { reviewDate: days }] })
        .select("projectId key title status due reviewDate reviewer")
        .session(session)
        .lean()) {
        const label = t.key + " · " + t.title;
        add(t.due, "Deadline", label, t.projectId, t._id);
        if (t.reviewer && t.status !== "Done")
          add(
            t.reviewDate || (t.status === "Review" ? t.due : null),
            t.reviewDate ? "Review" : "Review by deadline",
            label,
            t.projectId,
            t._id,
          );
      }
      for (const m of await Milestone.find({
        ...scope,
        dueAt: { $gte: new Date(q.from), $lte: new Date(q.to) },
      })
        .session(session)
        .lean())
        add(m.dueAt.toISOString().slice(0, 10), "Milestone", m.name, m.projectId);
      for (const s of await Sprint.find({ ...scope, $or: [{ start: days }, { end: days }] })
        .session(session)
        .lean()) {
        add(s.start, "Sprint start", s.name, s.projectId);
        add(s.end, "Sprint end", s.name, s.projectId);
      }
      const admin = ["owner", "admin"].includes(actor.role);
      const news = admin
        ? []
        : await Notification.distinct("announcementId", {
            workspaceId,
            userId,
            generation: actor.generation,
            type: "news",
          }).session(session);
      const audience = admin ? {} : { _id: { $in: news }, publishedAt: { $ne: null } };
      for (const n of await Announcement.find({
        workspaceId,
        ...audience,
        publishAt: { $gte: start, $lt: end },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
      })
        .select("title publishAt publishedAt")
        .session(session)
        .lean()) {
        const local = DateTime.fromJSDate(n.publishAt, { zone: q.zone });
        add(
          local.toISODate(),
          n.publishedAt ? "News" : "Scheduled",
          local.toFormat("HH:mm") + " · " + n.title,
          null,
          null,
          n._id,
        );
      }
      return {
        items: items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title)),
      };
    },
    { readConcern: { level: "snapshot" } },
  );
}
