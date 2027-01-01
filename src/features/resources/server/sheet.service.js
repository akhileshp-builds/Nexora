import "server-only";
import mongoose from "mongoose";
import { ApiError } from "../../../server/http/errors.js";
import { Workspace, prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership, projectAccess } from "../../projects/server/project.service.js";
import { Folder } from "../../projects/server/project-access.model.js";
import { Sheet, SheetRevision } from "./sheet.model.js";
import { rowsFor, storeRows } from "./sheet.repository.js";
import { template } from "../schemas/sheet.schema.js";
function check(test, code = "FORBIDDEN") {
  if (!test) throw new ApiError(code);
}
async function permissions(scope, userId, session) {
  const actor = await membership(scope.workspaceId, userId, session);
  const access = scope.projectId
    ? await projectAccess(scope.workspaceId, actor, scope.projectId, session)
    : null;
  const write =
    actor.role !== "viewer" &&
    (!access || (!access.project.archivedAt && access.role !== "viewer"));
  const admin = access ? access.role === "lead" : ["admin", "owner"].includes(actor.role);
  return {
    write,
    rights(row) {
      const owner =
        admin || (String(row.creator) === String(userId) && row.generation === actor.generation);
      return {
        visible: owner || row.access !== "private",
        manage: owner && write,
        edit: write && (owner || row.access === "shared") && !row.archived,
      };
    },
  };
}
export async function readSheets(workspaceId, userId, { projectId = null, id, page = 0 }) {
  await prepare();
  return mongoose.connection.transaction(
    async (session) => {
      const scope = { workspaceId, projectId };
      const { write, rights } = await permissions(scope, userId, session);
      if (!id) {
        const folders = await Folder.find(scope).select("name parentId").session(session).lean();
        const sheets = await Sheet.find(scope)
          .select("-columns -attachments")
          .sort({ updatedAt: -1 })
          .session(session)
          .lean();
        return {
          write,
          folders,
          sheets: sheets.filter((r) => rights(r).visible).map((r) => ({ ...r, ...rights(r) })),
        };
      }
      const row = await Sheet.findOne({ ...scope, _id: id })
        .session(session)
        .lean();
      check(row && rights(row).visible, "NOT_FOUND");
      const key = { ...scope, sheetId: id };
      const rows = await rowsFor(key, session, page);
      const history = page
        ? []
        : await SheetRevision.find(key).sort({ version: -1 }).limit(20).session(session).lean();
      return { ...row, ...rights(row), rows, history };
    },
    { readConcern: { level: "snapshot" } },
  );
}
export async function changeSheet(workspaceId, userId, c) {
  await prepare();
  return mongoose.connection.transaction(async (session) => {
    const scope = { workspaceId, projectId: c.projectId };
    check(
      await Workspace.updateOne({ _id: workspaceId }, { $inc: { revision: 1 } }, { session }).then(
        (r) => r.matchedCount,
      ),
      "NOT_FOUND",
    );
    const { write, rights } = await permissions(scope, userId, session);
    check(write);
    const actor = await membership(workspaceId, userId, session);
    const creation = {
      ...scope,
      creator: userId,
      generation: actor.generation,
      version: 1,
      archived: false,
    };
    let row, rows;
    if (c.action === "create") {
      row = new Sheet({
        ...creation,
        name: c.name,
        access: "shared",
        folderId: c.folderId,
        columns: c.prototype
          ? template
          : [template[0], template[4]].map((x, i) => ({ ...x, name: i ? "URL" : "Name" })),
      });
      rows = [];
    } else {
      row = await Sheet.findOne({ ...scope, _id: c.id }).session(session);
      check(row && rights(row).visible, "NOT_FOUND");
      const { manage, edit } = rights(row);
      check(c.action === "save" ? edit : manage);
      check(row.version === c.version && row.archived === (c.action === "restore"), "CONFLICT");
      row.version++;
      if (c.action === "duplicate") {
        rows = await rowsFor({ ...scope, sheetId: c.id }, session);
        row = new Sheet({
          ...creation,
          name: row.name.slice(0, 93) + " (copy)",
          access: row.access,
          folderId: row.folderId,
          columns: row.columns,
          attachments: row.attachments,
        });
      } else if (c.action === "save") {
        const { rows: values, ...fields } = c.sheet;
        check(
          manage ||
            (fields.name === row.name &&
              fields.access === row.access &&
              String(fields.folderId) === String(row.folderId) &&
              JSON.stringify(fields.columns) === JSON.stringify(row.columns)),
        );
        row.set(fields);
        rows = values;
      } else row.archived = c.action === "archive";
    }
    if (row.folderId)
      check(await Folder.exists({ ...scope, _id: row.folderId }).session(session), "NOT_FOUND");
    const key = { ...scope, sheetId: row._id };
    if (rows) {
      await storeRows(key, rows, session);
      row.count = rows.length;
    }
    await row.save({ session });
    await SheetRevision.create(
      [{ ...key, actor: userId, version: row.version, action: c.action, count: row.count }],
      { session },
    );
    return { id: row.id, version: row.version };
  });
}
