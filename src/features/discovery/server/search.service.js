import "server-only";
import { User } from "../../identity/server/models/user.model.js";
import { Membership } from "../../workspaces/server/models/workspace.model.js";
import { Task } from "../../tasks/server/task.model.js";
import { Folder } from "../../projects/server/project-access.model.js";
import { Sheet, SheetRow } from "../../resources/server/sheet.model.js";
import { Direct } from "../../chat/server/chat.model.js";
import { authorized, audience } from "../../chat/server/chat.service.js";
import { ApiError } from "../../../server/http/errors.js";
import { describe, links } from "./catalog.repository.js";
import { keyOf } from "../targets.js";
async function* matches(ctx, q) {
  const { actor, projects, workspaceId, userId, scope, sheetScope, ids, session } = ctx;
  const pattern = new RegExp(RegExp.escape(q), "i");
  for (const p of projects)
    if (pattern.test(p.name) || pattern.test(p.key)) yield describe("project", p);
  const stream = (query) => query.session(session).sort({ _id: 1 }).lean().cursor();
  for await (const task of stream(
    Task.find({
      workspaceId,
      projectId: { $in: ids },
      $or: [{ title: pattern }, { key: pattern }],
    }).select("projectId key title"),
  ))
    yield describe("task", task);
  if (ctx.directory) {
    const members = await Membership.find({ workspaceId, status: "active" })
      .select("userId")
      .session(session)
      .lean();
    const map = new Map(members.map((m) => [String(m.userId), m._id]));
    for await (const u of stream(
      User.find({
        _id: { $in: members.map((m) => m.userId) },
        status: "active",
        $or: [{ displayName: pattern }, { emailKey: pattern }],
      }).select("displayName emailKey"),
    ))
      yield {
        kind: "member",
        id: String(map.get(String(u._id))),
        label: u.displayName + " · " + u.emailKey,
      };
  }
  for await (const folder of stream(Folder.find({ ...scope, name: pattern })))
    yield describe("folder", folder);
  const sheets = await Sheet.find(sheetScope).sort({ _id: 1 }).session(session).lean();
  for (const s of sheets) {
    if (pattern.test(s.name)) yield describe("sheet", s);
    for (const link of s.attachments)
      if (pattern.test(link))
        yield { ...describe("resource", s), link, label: s.name + " · " + link };
  }
  const byId = new Map(sheets.map((s) => [String(s._id), s]));
  for await (const row of stream(
    SheetRow.find({ ...scope, sheetId: { $in: sheets.map((s) => s._id) }, values: pattern }),
  )) {
    const s = byId.get(String(row.sheetId));
    if (String(s.projectId) !== String(row.projectId)) continue;
    const label = s.name + " · " + (row.values[0] || "Row " + (row.position + 1));
    const urls = links(s, row);
    if (!urls.length) yield { ...describe("sheet", s), label };
    for (const link of urls)
      yield { ...describe("resource", s), label: label + " · " + link, link };
  }
  for await (const r of stream(
    Direct.find({
      ...audience(workspaceId, actor),
      state: "accepted",
      $or: [{ kind: null }, { name: pattern }],
    }).select("name kind people"),
  )) {
    try {
      await authorized(actor, r._id, session);
    } catch (e) {
      if (e instanceof ApiError && e.code === "NOT_FOUND") continue;
      throw e;
    }
    const label = r.kind
      ? r.name
      : (
          await User.findById(r.people.find((p) => String(p.userId) !== String(userId)).userId)
            .select("displayName")
            .session(session)
        )?.displayName;
    if (label && pattern.test(label)) yield { kind: "conversation", id: String(r._id), label };
  }
}
export async function search(ctx, { q, page }) {
  const items = [],
    seen = new Set();
  if (q)
    for await (const item of matches(ctx, q)) {
      const key = keyOf(item);
      if (seen.has(key)) continue;
      seen.add(key);
      if (seen.size <= page * 10) continue;
      if (items.length === 10) return { items, more: true };
      items.push(item);
    }
  return { items, more: false };
}
