import "server-only";
import { enqueue } from "../../realtime/server/outbox.service.js";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { Workspace, prepare, AuditLog } from "../../workspaces/server/models/workspace.model.js";
import {
  membership,
  projectAccess,
  visibleProjects,
} from "../../projects/server/project.service.js";
import { ProjectMembership } from "../../projects/server/project-access.model.js";
import { Task } from "../../tasks/server/task.model.js";
import { ApiError } from "../../../server/http/errors.js";
import { WorkSession, WorkEvent } from "./work-session.model.js";

function check(value, code = "CONFLICT") {
  if (!value) throw new ApiError(code);
}
const admin = (actor) => ["admin", "owner"].includes(actor.role);
async function canWork(workspaceId, actor, projectId, session) {
  const { role, project } = await projectAccess(workspaceId, actor, projectId, session);
  check(!project.archivedAt && role !== "viewer" && actor.role !== "viewer", "FORBIDDEN");
}
async function validateInterval(row, index, interval, now, session) {
  const { start, end } = interval;
  check(index < row.intervals.length && start < end && end <= now, "INVALID_REQUEST");
  check(
    (!index || row.intervals[index - 1].end <= start) &&
      (!row.intervals[index + 1] || end <= row.intervals[index + 1].start),
  );
  check(
    !(await WorkSession.exists({
      workspaceId: row.workspaceId,
      userId: row.userId,
      _id: { $ne: row._id },
      intervals: {
        $elemMatch: { start: { $lt: end }, $or: [{ end: null }, { end: { $gt: start } }] },
      },
    }).session(session)),
  );
}
export async function changeTime(workspaceId, userId, c) {
  await prepare();
  return mongoose.connection.transaction(async (session) => {
    check(
      await Workspace.findOneAndUpdate(
        { _id: workspaceId },
        { $inc: { revision: 1 } },
        { session },
      ),
      "NOT_FOUND",
    );
    const actor = await membership(workspaceId, userId, session);
    const key = { workspaceId, actorId: userId, requestId: c.requestId };
    const digest = createHash("sha256").update(JSON.stringify(c)).digest("hex");
    const prior = await WorkEvent.findOne(key).session(session);
    if (prior) {
      check(prior.digest === digest);
      return { sessionId: prior.sessionId, state: prior.state, version: prior.version };
    }
    const now = new Date();
    const own = { workspaceId, userId };
    let row;
    if (c.action === "check-in") {
      await canWork(workspaceId, actor, c.projectId, session);
      if (c.taskId)
        check(
          await Task.exists({ workspaceId, projectId: c.projectId, _id: c.taskId }).session(
            session,
          ),
          "NOT_FOUND",
        );
      check(
        !(await WorkSession.exists({
          ...own,
          $or: [{ open: true }, { "intervals.end": { $gt: now } }],
        }).session(session)),
      );
      row = new WorkSession({
        ...own,
        projectId: c.projectId,
        taskId: c.taskId,
        open: true,
        state: "Working",
        checkInAt: now,
        version: 0,
        intervals: [{ start: now }],
      });
    } else {
      const decision = c.action === "decide";
      if (decision) check(admin(actor), "FORBIDDEN");
      row = await WorkSession.findOne({
        workspaceId,
        _id: c.sessionId,
        ...(decision ? {} : { userId }),
      }).session(session);
      check(row, "NOT_FOUND");
      check(row.version === c.version);
      const last = row.intervals.at(-1);
      if (c.action === "correct" || decision) {
        check(!row.open);
        await projectAccess(workspaceId, actor, row.projectId, session);
        if (decision) {
          check(String(row.userId) !== userId, "FORBIDDEN");
          const request = row.corrections.at(-1);
          check(row.pending && request?.status === "Pending");
          if (c.approve) {
            await validateInterval(row, request.index, request.after, now, session);
            row.intervals.set(request.index, request.after.toObject());
          }
          request.status = c.approve ? "Approved" : "Rejected";
          request.decidedAt = now;
          request.decidedBy = userId;
          row.pending = false;
        } else {
          check(!row.pending);
          const after = { start: new Date(c.start), end: new Date(c.end) };
          await validateInterval(row, c.index, after, now, session);
          row.corrections.push({
            index: c.index,
            before: row.intervals[c.index].toObject(),
            after,
            reason: c.reason,
            status: "Pending",
            requestedAt: now,
          });
          row.pending = true;
        }
        await AuditLog.create(
          [
            {
              workspaceId,
              actorId: userId,
              targetId: row._id,
              event: "time.correction." + row.corrections.at(-1).status,
            },
          ],
          { session },
        );
      } else {
        check(row.open && now >= (last.end || last.start));
        if (c.action === "resume") {
          check(row.state === "Paused");
          await canWork(workspaceId, actor, row.projectId, session);
          check(
            !(await WorkSession.exists({
              ...own,
              _id: { $ne: row._id },
              "intervals.end": { $gt: now },
            }).session(session)),
          );
          row.intervals.push({ start: now });
          row.state = "Working";
        } else if (c.action === "pause") {
          check(row.state === "Working");
          last.end = now;
          row.state = "Paused";
        } else {
          check(c.action === "checkout" && c.summary?.trim(), "INVALID_REQUEST");
          if (row.state === "Working") last.end = now;
          Object.assign(row, {
            state: "Completed",
            open: false,
            checkoutAt: now,
            summary: c.summary.trim(),
            blockers: c.blockers,
            nextSteps: c.nextSteps,
          });
        }
      }
    }
    row.version++;
    await row.save({ session });
    const result = { sessionId: row._id, state: row.state, version: row.version };
    await WorkEvent.create([{ ...key, ...result, digest, at: now, action: c.action }], { session });
    await enqueue(session, "work-session.updated", workspaceId, "user", row.userId);
    return result;
  });
}

export async function timesheet(workspaceId, userId, query) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const projects = await visibleProjects(workspaceId, actor);
  const ids = projects.map((p) => p._id);
  const other = query.userId && query.userId !== userId;
  check(!other || admin(actor), "FORBIDDEN");
  const scope = {
    workspaceId,
    userId: query.userId || userId,
    ...(other ? { projectId: { $in: ids } } : {}),
  };
  const rows = await WorkSession.find({
    ...scope,
    intervals: {
      $elemMatch: {
        start: { $lt: new Date(query.end) },
        $or: [{ end: null }, { end: { $gt: new Date(query.start) } }],
      },
    },
  })
    .sort({ checkInAt: -1 })
    .lean();
  const current = await WorkSession.findOne({ workspaceId, userId, open: true }).lean();
  const pending = admin(actor)
    ? await WorkSession.find({
        workspaceId,
        pending: true,
        userId: { $ne: userId },
        projectId: { $in: ids },
      }).lean()
    : [];
  const accessible = new Set(ids.map(String));
  function sanitize(r) {
    if (!r || accessible.has(String(r.projectId))) return r;
    return {
      _id: r._id,
      state: r.state,
      intervals: r.intervals,
      version: r.version,
      open: r.open,
      checkInAt: r.checkInAt,
      checkoutAt: r.checkoutAt,
    };
  }
  const grants = await ProjectMembership.distinct("projectId", {
    workspaceId,
    userId,
    generation: actor.generation,
    role: "contributor",
  });
  const granted = new Set(grants.map(String));
  const allowed = projects
    .filter(
      (p) =>
        actor.role !== "viewer" &&
        !p.archivedAt &&
        ((String(p.leadId) === userId && p.generation === actor.generation) ||
          granted.has(String(p._id))),
    )
    .map((p) => p._id);
  return {
    allowed,
    now: Date.now(),
    rows: rows.map(sanitize),
    current: sanitize(current),
    pending,
  };
}
