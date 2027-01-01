import "server-only";
import { User } from "../../identity/server/models/user.model.js";
import { Membership } from "../../workspaces/server/models/workspace.model.js";
import { ProjectActivity } from "../../projects/server/project-access.model.js";
import { Sheet, SheetRevision } from "../../resources/server/sheet.model.js";
import { WorkEvent, WorkSession } from "../../time/server/work-session.model.js";
import { Notification, Announcement } from "../../notifications/server/notification.model.js";
import { describe } from "./catalog.repository.js";
export async function activity(ctx, projectId) {
  const { workspaceId, userId, session, personal, admin } = ctx;
  const projects = ctx.projects.filter((p) => !projectId || String(p._id) === projectId);
  const byId = new Map(projects.map((p) => [String(p._id), p]));
  const scope = { workspaceId, projectId: { $in: projects.map((p) => p._id) } };
  const events = [];
  function add(r, actor, action, target, at = r.createdAt, summary) {
    events.push({ eventId: String(r._id), actor: String(actor), action, target, at, summary });
  }
  const latest = (query, field = "createdAt") =>
    query
      .sort({ [field]: -1, _id: -1 })
      .limit(100)
      .session(session)
      .lean();
  const projectTarget = (id) => describe("project", byId.get(String(id)));
  for (const r of await latest(ProjectActivity.find(scope)))
    add(r, r.actorId, r.event, projectTarget(r.projectId));
  const sheets = await Sheet.find({ ...ctx.sheetScope, ...(projectId ? scope : {}) })
    .select("name projectId")
    .session(session)
    .lean();
  const bySheet = new Map(sheets.map((s) => [String(s._id), s]));
  for (const r of await latest(
    SheetRevision.find({ workspaceId, sheetId: { $in: sheets.map((s) => s._id) } }),
  )) {
    const sheet = bySheet.get(String(r.sheetId));
    if (String(sheet.projectId) === String(r.projectId))
      add(r, r.actor, "Sheet · " + r.action, describe("sheet", sheet));
  }
  const sessions = await WorkSession.distinct("_id", scope).session(session);
  const work = await latest(
    WorkEvent.find({
      workspaceId,
      sessionId: { $in: sessions },
      action: { $in: ["check-in", "pause", "resume", "checkout"] },
    }),
    "at",
  );
  const details = await WorkSession.find({ ...scope, _id: { $in: work.map((w) => w.sessionId) } })
    .select("projectId userId summary")
    .session(session)
    .lean();
  for (const r of work) {
    const w = details.find((w) => String(w._id) === String(r.sessionId));
    if (w)
      add(
        r,
        r.actorId,
        r.action,
        projectTarget(w.projectId),
        r.at,
        r.action === "checkout" && (admin || String(w.userId) === String(userId))
          ? w.summary
          : undefined,
      );
  }
  if (!projectId) {
    if (ctx.directory)
      for (const m of await latest(Membership.find({ workspaceId, status: "active" }), "joinedAt"))
        add(m, m.userId, "Joined workspace", null, m.joinedAt || m.createdAt);
    const news = await Notification.distinct("announcementId", {
      ...personal,
      type: "news",
    }).session(session);
    for (const n of await latest(
      Announcement.find({
        workspaceId,
        _id: { $in: news },
        publishedAt: { $ne: null },
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      }),
      "publishedAt",
    ))
      add(
        n,
        n.author,
        "Published announcement",
        { kind: "news", id: String(n._id), label: n.title },
        n.publishedAt,
      );
  }
  const items = events
    .sort((a, b) => b.at - a.at || b.eventId.localeCompare(a.eventId))
    .slice(0, 100);
  const actors = await User.find({ _id: { $in: items.map((i) => i.actor) }, status: "active" })
    .select("displayName")
    .session(session)
    .lean();
  const names = new Map(actors.map((a) => [String(a._id), a.displayName]));
  for (const item of items) item.actor = names.get(item.actor) || "Former member";
  return { items };
}
