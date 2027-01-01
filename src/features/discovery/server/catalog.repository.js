import "server-only";
import { membership, visibleProjects } from "../../projects/server/project.service.js";
import { roles } from "../../workspaces/permissions.js";
import { Sheet, SheetRow } from "../../resources/server/sheet.model.js";
import { Task } from "../../tasks/server/task.model.js";
import { Folder } from "../../projects/server/project-access.model.js";
import { keyOf } from "../targets.js";
export async function catalog(workspaceId, userId, session) {
  const actor = await membership(workspaceId, userId, session);
  const projects = (await visibleProjects(workspaceId, actor, session)).filter(
    (p) => !p.archivedAt,
  );
  const ids = projects.map((p) => p._id);
  const leads = projects
    .filter((p) => String(p.leadId) === String(userId) && p.generation === actor.generation)
    .map((p) => p._id);
  const admin = ["admin", "owner"].includes(actor.role);
  const scope = { workspaceId, projectId: { $in: [null, ...ids] } };
  const sheetScope = {
    ...scope,
    archived: false,
    $or: [
      { access: { $in: ["shared", "readonly"] } },
      { creator: userId, generation: actor.generation },
      { projectId: { $in: admin ? [null, ...leads] : leads } },
    ],
  };
  return {
    actor,
    admin,
    projects,
    ids,
    scope,
    sheetScope,
    session,
    workspaceId,
    userId,
    personal: { workspaceId, userId, generation: actor.generation },
    directory: roles[actor.role].includes("directory") && actor.permissions.includes("directory"),
  };
}
export function describe(kind, r) {
  return {
    kind,
    id: String(r._id),
    projectId: r.projectId ? String(r.projectId) : null,
    label: kind === "task" ? r.key + " · " + r.title : r.name,
  };
}
export function links(sheet, row) {
  return row.values.filter(
    (v, i) => v && sheet.columns[i]?.type === "url" && /^https:\/\//i.test(v),
  );
}
export async function resolve(ctx, refs) {
  const { scope, projects, ids, sheetScope, session } = ctx;
  const found = new Map();
  function add(item) {
    found.set(keyOf(item), item);
  }
  const requested = (...kinds) => refs.filter((r) => kinds.includes(r.kind)).map((r) => r.id);
  for (const p of projects) add(describe("project", p));
  const tasks = requested("task"),
    folders = requested("folder"),
    sheets = requested("sheet", "resource");
  if (tasks.length)
    for (const t of await Task.find({ ...scope, projectId: { $in: ids }, _id: { $in: tasks } })
      .select("key title projectId")
      .session(session)
      .lean())
      add(describe("task", t));
  if (folders.length)
    for (const f of await Folder.find({ ...scope, _id: { $in: folders } })
      .session(session)
      .lean())
      add(describe("folder", f));
  if (sheets.length) {
    const rows = await Sheet.find({ ...sheetScope, _id: { $in: sheets } })
      .session(session)
      .lean();
    const byId = new Map(rows.map((s) => [String(s._id), s]));
    function resource(s, link) {
      add({ ...describe("resource", s), link, label: s.name + " · " + link });
    }
    for (const s of rows) {
      add(describe("sheet", s));
      for (const link of s.attachments) resource(s, link);
    }
    const urls = refs.filter((r) => r.kind === "resource").map((r) => r.link);
    if (urls.length)
      for (const row of await SheetRow.find({
        ...scope,
        sheetId: { $in: rows.map((s) => s._id) },
        values: { $in: urls },
      })
        .session(session)
        .lean()) {
        const s = byId.get(String(row.sheetId));
        if (String(s.projectId) === String(row.projectId))
          for (const link of links(s, row)) resource(s, link);
      }
  }
  return refs.flatMap((r) => (found.has(keyOf(r)) ? [{ ...found.get(keyOf(r)), at: r.at }] : []));
}
