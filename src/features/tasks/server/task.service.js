import "server-only";
import { notify } from "../../notifications/server/notify.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
import mongoose from "mongoose";
import { Workspace, prepare } from "../../workspaces/server/models/workspace.model.js";
import { User } from "../../identity/server/models/user.model.js";
import { ProjectMembership } from "../../projects/server/project-access.model.js";
import { Project } from "../../projects/server/project.model.js";
import { membership, projectAccess, record } from "../../projects/server/project.service.js";
import { Task, TaskComment } from "./task.model.js";
import { ApiError } from "../../../server/http/errors.js";
import { destinations, ordered } from "../workflow.js";
function check(ok, code = "FORBIDDEN") {
  if (!ok) throw new ApiError(code);
}
export async function executeTask(workspaceId, userId, c) {
  await prepare();
  return mongoose.connection.transaction((session) =>
    taskInTransaction(workspaceId, userId, c, session),
  );
}
export async function taskInTransaction(workspaceId, userId, c, session) {
  if (!session?.inTransaction()) throw new Error("Task write requires transaction");
  const { projectId, taskId, action, fields: f } = c;
  const scope = { workspaceId, projectId };
  check(
    await Workspace.findOneAndUpdate({ _id: workspaceId }, { $inc: { revision: 1 } }, { session }),
    "NOT_FOUND",
  );
  const actor = await membership(workspaceId, userId, session);
  const { project, role } = await projectAccess(workspaceId, actor, projectId, session);
  check(!project.archivedAt && role !== "viewer" && actor.role !== "viewer");
  const lead = role === "lead";
  async function eligible(id, mention = false) {
    const member = await membership(workspaceId, id, session);
    const access = await projectAccess(workspaceId, member, projectId, session);
    check(
      mention
        ? access.role !== "viewer" ||
            (await ProjectMembership.exists({
              ...scope,
              userId: id,
              generation: member.generation,
            }).session(session))
        : access.role !== "viewer" && member.role !== "viewer",
    );
    check(await User.exists({ _id: id, status: "active" }).session(session));
  }
  const tasks = JSON.parse(
    JSON.stringify(
      await Task.find(scope).select("-description -attachments").session(session).lean(),
    ),
  );
  const byId = new Map(tasks.map((t) => [t._id, t]));
  const t = byId.get(taskId);
  if (action !== "create") {
    check(t, "NOT_FOUND");
    check(t.version === c.version, "CONFLICT");
  }
  let comment;
  let event = action;
  let patch = {};
  let key = t?.key;
  if (f) {
    const reviewDate = f.reviewDate === undefined ? t?.reviewDate : f.reviewDate;
    check(
      !reviewDate ||
        (f.reviewer && (!f.start || reviewDate >= f.start) && (!f.due || reviewDate <= f.due)),
      "INVALID_REQUEST",
    );
    check(!f.reviewer || f.reviewer !== f.assignee, "INVALID_REQUEST");
    if (t)
      check(
        (lead || t.assignee === userId) &&
          !["Done", "Review"].includes(t.status) &&
          t.parent === f.parent,
      );
    check(lead || !f.assignee || f.assignee === userId);
    if (f.assignee) await eligible(f.assignee);
    else check(t?.status !== "In Progress", "INVALID_REQUEST");
    if (f.reviewer) await eligible(f.reviewer);
    if (f.parent) {
      const p = byId.get(f.parent);
      check(p && !p.parent && p.status !== "Done", "INVALID_REQUEST");
    }
    const queue = [...f.dependencies],
      seen = new Set();
    while (queue.length) {
      const id = queue.pop();
      if (seen.has(id)) continue;
      check(id !== taskId && byId.has(id), "INVALID_REQUEST");
      seen.add(id);
      queue.push(...byId.get(id).dependencies);
    }
    if (!t) {
      const next = await Project.findOneAndUpdate(
        { _id: projectId, workspaceId },
        { $inc: { taskSequence: 1 } },
        { returnDocument: "after", session },
      );
      key = next.key + "-" + next.taskSequence;
      const position = tasks.reduce(
        (n, x) => (x.status === "Backlog" ? Math.max(n, x.position + 1) : n),
        0,
      );
      await Task.create([{ ...scope, ...f, key, position, reporter: userId }], { session });
    } else {
      patch = f;
      if (f.assignee !== t.assignee) event = "reassigned";
    }
  } else if (action === "comment") {
    for (const id of c.mentions) await eligible(id, true);
    [comment] = await TaskComment.create(
      [{ ...scope, taskId, author: userId, body: c.body, mentions: c.mentions }],
      { session },
    );
  } else if (action === "reviewer") {
    check(lead && t.status === "Review" && c.reviewer !== t.assignee);
    let unavailable = false;
    try {
      await eligible(t.reviewer);
    } catch (error) {
      if (!(error instanceof ApiError) || !["NOT_FOUND", "FORBIDDEN"].includes(error.code))
        throw error;
      unavailable = true;
    }
    check(unavailable);
    await eligible(c.reviewer);
    event = "replaced unavailable reviewer";
    patch = { reviewer: c.reviewer };
  } else {
    const { status, index, reason } = c;
    if (status === t.status) check(lead || t.assignee === userId || t.reviewer === userId);
    else {
      check(destinations(t, userId, lead).includes(status));
      if (["In Progress", "Review", "Done"].includes(status)) {
        check(t.assignee, "INVALID_REQUEST");
        await eligible(t.assignee);
      }
      if (status === "Review") {
        check(t.reviewer && t.reviewer !== t.assignee, "INVALID_REQUEST");
        await eligible(t.reviewer);
      }
      if (status === "Done") check(t.assignee !== userId && t.reviewer === userId);
      if (status === "Done")
        check(!tasks.some((x) => x.parent === taskId && x.status !== "Done"), "CONFLICT");
      if (t.status === "Done" || (t.status === "Review" && status === "In Progress")) {
        check(reason, "INVALID_REQUEST");
        check(byId.get(t.parent)?.status !== "Done", "CONFLICT");
      }
      patch.completedAt = status === "Done" ? new Date() : null;
    }
    const column = ordered(tasks, t, status, index);
    check(index === undefined || index < column.length, "CONFLICT");
    const writes = [];
    for (const row of column) {
      if (row._id === taskId) patch = { ...patch, status, position: row.position };
      else if (row.position !== byId.get(row._id).position)
        writes.push({
          updateOne: {
            filter: { ...scope, _id: row._id, version: row.version },
            update: { $set: { position: row.position }, $inc: { version: 1 } },
          },
        });
    }
    if (writes.length)
      check((await Task.bulkWrite(writes, { session })).matchedCount === writes.length, "CONFLICT");
    event = t.status + " → " + status + (reason ? " · " + reason : "");
  }
  if (t)
    check(
      (
        await Task.updateOne(
          { ...scope, _id: taskId, version: c.version },
          { $set: patch, $inc: { version: 1 } },
          { session },
        )
      ).matchedCount,
      "CONFLICT",
    );
  await record(
    project,
    actor,
    key + " · " + event,
    session,
    action === "move" && t.status !== c.status
      ? { taskKey: key, transition: t.status + " → " + c.status }
      : undefined,
  );
  await enqueue(session, t ? "task.updated" : "task.created", workspaceId, "project", projectId);
  if (f?.assignee && f.assignee !== t?.assignee)
    await enqueue(session, "task.assigned", workspaceId, "project", projectId);
  const saved = await Task.findOne({ ...scope, key }).session(session);
  const base = { projectId, taskId: saved._id, eventKey: "task:" + saved.id + ":" + saved.version };
  if (f?.assignee && f.assignee !== t?.assignee)
    await notify(session, workspaceId, [f.assignee], {
      ...base,
      type: "task",
      title: t ? "Task reassigned" : "Task assigned",
    });
  if (c.status === "Done" && t.status !== "Done")
    await notify(session, workspaceId, [t.assignee, t.reporter], {
      ...base,
      type: "task",
      title: "Task completed",
    });
  if ((c.status === "Review" && t.status !== "Review") || action === "reviewer")
    await notify(session, workspaceId, [saved.reviewer], {
      ...base,
      type: "task",
      title: "Review requested",
    });
  if (action === "comment")
    await notify(session, workspaceId, c.mentions, {
      ...base,
      eventKey: "comment:" + comment.id,
      type: "mention",
      title: "Task mention",
    });
  return { key };
}
