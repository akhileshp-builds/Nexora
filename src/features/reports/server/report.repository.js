import "server-only";
import { Task } from "../../tasks/server/task.model.js";
import { WorkSession } from "../../time/server/work-session.model.js";
import { Milestone, ProjectActivity } from "../../projects/server/project-access.model.js";
const count = (test) => ({ $sum: { $cond: [test, 1, 0] } });
const eq = (field, value) => ({ $eq: [field, value] });
const day = (field, zone) => ({
  $dateToString: { date: field, format: "%Y-%m-%d", timezone: zone },
});
const run = (model, pipeline, session) =>
  model.aggregate(pipeline).session(session).option({ maxTimeMS: 15000 });
const filters = (q, prefix = "") => ({
  ...(q.priority && { [prefix + "priority"]: q.priority }),
  ...(q.status && { [prefix + "status"]: q.status }),
});
export async function tasks(ctx, q, period, session) {
  const { start, until, today, zone } = period;
  const done = eq("$status", "Done"),
    pending = { $ne: ["$status", "Done"] };
  const dated = { $gt: ["$due", ""] };
  return run(
    Task,
    [
      {
        $match: {
          ...ctx.scope,
          ...filters(q),
          type: { $ne: "Subtask" },
          ...(ctx.member && { assignee: ctx.member }),
        },
      },
      {
        $set: {
          finished: {
            $and: [done, { $gte: ["$completedAt", start] }, { $lt: ["$completedAt", until] }],
          },
        },
      },
      {
        $group: {
          _id: {
            project: "$projectId",
            person: "$assignee",
            status: "$status",
            day: { $cond: ["$finished", day("$completedAt", zone), null] },
          },
          total: { $sum: 1 },
          assigned: count({ $ne: [{ $ifNull: ["$assignee", null] }, null] }),
          done: count(done),
          completed: count("$finished"),
          pending: count(pending),
          blocked: count({ $and: [pending, "$blocked"] }),
          overdue: count({ $and: [pending, dated, { $lt: ["$due", today] }] }),
          dated: count({ $and: ["$finished", dated] }),
          onTime: count({
            $and: ["$finished", dated, { $lte: [day("$completedAt", zone), "$due"] }],
          }),
          estimated: count({ $isNumber: "$hours" }),
          pendingEstimated: count({ $and: [pending, { $isNumber: "$hours" }] }),
          estimate: { $sum: "$hours" },
          remaining: { $sum: { $cond: [pending, "$hours", 0] } },
          missingDue: count({ $and: [pending, { $not: [dated] }] }),
        },
      },
    ],
    session,
  );
}
export function milestones(ctx, session) {
  return run(
    Milestone,
    [
      { $match: ctx.scope },
      {
        $group: {
          _id: { project: "$projectId" },
          milestones: { $sum: 1 },
          achieved: count({ $eq: [{ $type: "$completedAt" }, "date"] }),
        },
      },
    ],
    session,
  );
}
export function reviews(ctx, q, { start, until }, session) {
  const accepted = "Review → Done",
    returned = "Review → In Progress",
    reopened = "Done → To Do";
  return run(
    ProjectActivity,
    [
      { $match: { ...ctx.scope, createdAt: { $gte: start, $lt: until } } },
      // Older activity rows carry the task key and transition in the display string.
      { $set: { parts: { $split: ["$event", " · "] } } },
      {
        $set: {
          taskKey: { $ifNull: ["$taskKey", { $arrayElemAt: ["$parts", 0] }] },
          transition: { $ifNull: ["$transition", { $arrayElemAt: ["$parts", 1] }] },
        },
      },
      { $match: { transition: { $in: [accepted, returned, reopened] } } },
      {
        $lookup: {
          from: Task.collection.name,
          let: { p: "$projectId", k: "$taskKey" },
          pipeline: [
            {
              $match: {
                workspaceId: ctx.scope.workspaceId,
                type: { $ne: "Subtask" },
                ...filters(q),
                ...(ctx.member && { assignee: ctx.member }),
                $expr: { $and: [eq("$projectId", "$$p"), eq("$key", "$$k")] },
              },
            },
            { $project: { assignee: 1 } },
          ],
          as: "task",
        },
      },
      { $unwind: "$task" },
      {
        $group: {
          _id: { project: "$projectId", person: "$task.assignee", task: "$taskKey" },
          accepted: count(eq("$transition", accepted)),
          returned: count(eq("$transition", returned)),
          reopened: { $max: { $cond: [eq("$transition", reopened), 1, 0] } },
        },
      },
    ],
    session,
  );
}
// Pair each estimate once with the assignee's logged intervals through completion.
export function comparison(ctx, q, { start, until }, session) {
  if (q.status && q.status !== "Done") return [];
  const worker = ctx.member ?? (!ctx.admin ? ctx.actor.userId : null);
  return run(
    Task,
    [
      {
        $match: {
          ...ctx.scope,
          ...filters(q),
          type: { $ne: "Subtask" },
          completedAt: { $gte: start, $lt: until },
          hours: { $type: "number" },
          assignee: worker ?? { $ne: null },
        },
      },
      { $match: { status: "Done" } },
      {
        $lookup: {
          from: WorkSession.collection.name,
          let: { task: "$_id", project: "$projectId", person: "$assignee", cutoff: "$completedAt" },
          pipeline: [
            {
              $match: {
                workspaceId: ctx.scope.workspaceId,
                $expr: {
                  $and: [
                    eq("$taskId", "$$task"),
                    eq("$userId", "$$person"),
                    eq("$projectId", "$$project"),
                  ],
                },
              },
            },
            { $unwind: "$intervals" },
            { $match: { $expr: { $lt: ["$intervals.start", "$$cutoff"] } } },
            {
              $group: {
                _id: null,
                logged: {
                  $sum: {
                    $max: [
                      0,
                      {
                        $subtract: [
                          { $min: [{ $ifNull: ["$intervals.end", "$$cutoff"] }, "$$cutoff"] },
                          "$intervals.start",
                        ],
                      },
                    ],
                  },
                },
              },
            },
          ],
          as: "logs",
        },
      },
      { $unwind: "$logs" },
      {
        $group: {
          _id: { project: "$projectId", person: "$assignee" },
          paired: { $sum: 1 },
          planned: { $sum: "$hours" },
          actual: { $sum: "$logs.logged" },
        },
      },
    ],
    session,
  );
}
export function time(ctx, q, { start, until }, session) {
  const worker = ctx.member ?? (!ctx.admin ? ctx.actor.userId : null);
  const clip = (a, b) => ({
    $max: [0, { $subtract: [{ $min: [b, until] }, { $max: [a, start] }] }],
  });
  const filtered = Boolean(q.priority || q.status);
  return run(
    WorkSession,
    [
      {
        $match: {
          ...ctx.scope,
          ...(worker && { userId: worker }),
          $or: [
            { checkInAt: { $lt: until }, $or: [{ open: true }, { checkoutAt: { $gt: start } }] },
            { intervals: { $elemMatch: { start: { $lt: until }, end: { $gt: start } } } },
          ],
        },
      },
      ...(filtered
        ? [
            {
              $lookup: {
                from: Task.collection.name,
                localField: "taskId",
                foreignField: "_id",
                as: "task",
              },
            },
            { $unwind: "$task" },
            {
              $match: {
                "task.workspaceId": ctx.scope.workspaceId,
                ...filters(q, "task."),
                $expr: eq("$task.projectId", "$projectId"),
              },
            },
          ]
        : []),
      {
        $set: {
          active: {
            $reduce: {
              input: "$intervals",
              initialValue: 0,
              in: { $add: ["$$value", clip("$$this.start", { $ifNull: ["$$this.end", until] })] },
            },
          },
          elapsed: clip("$checkInAt", { $ifNull: ["$checkoutAt", until] }),
        },
      },
      {
        $group: {
          _id: { project: "$projectId", person: "$userId" },
          active: { $sum: "$active" },
          paused: { $sum: { $max: [0, { $subtract: ["$elapsed", "$active"] }] } },
          open: count("$open"),
        },
      },
    ],
    session,
  );
}
