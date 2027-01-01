import "server-only";
import mongoose from "mongoose";
import { Sprint } from "../../planning/server/sprint.model.js";
import { DateTime } from "luxon";
import { prepare } from "../../workspaces/server/models/workspace.model.js";
import { statuses } from "../../tasks/workflow.js";
import { scopeFor, windowFor } from "./scope.js";
import { tasks, milestones, time, reviews, comparison } from "./report.repository.js";
const metrics =
  "total assigned pending done completed blocked overdue dated onTime estimated estimate pendingEstimated remaining missingDue accepted returned reopened active paused open paired planned actual milestones achieved".split(
    " ",
  );
const empty = () => Object.fromEntries(metrics.map((k) => [k, 0]));
function combine(target, row) {
  for (const field of metrics) target[field] += row[field] ?? 0;
}
function ratio(a, b) {
  return b ? Math.round((1000 * a) / b) / 10 : null;
}
function present(row) {
  return {
    ...row,
    estimate: row.estimated ? row.estimate : null,
    remaining: row.pendingEstimated ? row.remaining : null,
    active: row.active / 3600000,
    paused: row.paused / 3600000,
    actual: row.paired ? row.actual / 3600000 : null,
    planned: row.paired ? row.planned : null,
    progress: ratio(row.done, row.total),
    punctuality: ratio(row.onTime, row.dated),
    acceptance: ratio(row.accepted, row.accepted + row.returned),
    milestoneRate: ratio(row.achieved, row.milestones),
    unassigned: row.total - row.assigned,
    undated: row.completed - row.dated,
  };
}
export async function report(workspaceId, userId, q, now = new Date()) {
  await prepare();
  const period = windowFor(q, now);
  return mongoose.connection.transaction(
    async (session) => {
      const ctx = await scopeFor(workspaceId, userId, q, session);
      const summary = empty();
      const projects = new Map(
        ctx.selected.map((p) => [String(p._id), { ...empty(), name: p.name, status: p.status }]),
      );
      const people = new Map(
        ctx.users
          .filter((u) => !ctx.member || String(u._id) === String(ctx.member))
          .map((u) => [String(u._id), { ...empty(), name: u.displayName || "Member" }]),
      );
      const days = new Map();
      for (
        let d = DateTime.fromISO(q.from, { zone: q.zone });
        d.toISODate() <= q.to && d.toISODate() <= period.today;
        d = d.plus({ days: 1 })
      )
        days.set(d.toISODate(), 0);
      const workflow = new Map(statuses.map((s) => [s, 0]));
      function collect(rows) {
        for (const row of rows) {
          const { project, person, day, status } = row._id;
          combine(summary, row);
          combine(projects.get(String(project)), row);
          if (people.has(String(person))) combine(people.get(String(person)), row);
          if (day) days.set(day, (days.get(day) ?? 0) + row.completed);
          if (status) workflow.set(status, workflow.get(status) + row.total);
        }
      }
      if (projects.size) {
        collect(await tasks(ctx, q, period, session));
        collect(await milestones(ctx, session));
        if (period.until > period.start) {
          collect(await time(ctx, q, period, session));
          collect(await comparison(ctx, q, period, session));
          collect(await reviews(ctx, q, period, session));
        }
      }
      const closed =
        !projects.size || q.member || q.priority || q.status
          ? []
          : await Sprint.find({
              ...ctx.scope,
              state: "completed",
              completedAt: { $gte: period.start, $lt: period.until },
            })
              .session(session)
              .select("projectId name initial total done completedAt")
              .sort({ completedAt: -1 })
              .lean();
      const sprints = closed.map((s) => ({
        name: projects.get(String(s.projectId)).name + " · " + s.name,
        initial: s.initial,
        total: s.total,
        velocity: s.done,
        carry: s.total - s.done,
        progress: ratio(s.done, s.total),
        closed: DateTime.fromJSDate(s.completedAt, { zone: q.zone }).toISODate(),
      }));
      const option = (u) => ({ id: String(u._id), name: u.displayName || u.name || "Member" });
      return {
        asOf: now,
        sprints,
        filters: q,
        admin: ctx.admin,
        projectOptions: ctx.projects.map(option),
        memberOptions: ctx.users.map(option),
        summary: {
          ...present(summary),
          projects: projects.size,
          activeProjects: ctx.selected.filter((p) => p.status === "active").length,
        },
        projects: Array.from(projects.values(), present),
        people: Array.from(people.values(), present),
        daily: Array.from(days, ([date, completed]) => ({ date, completed })),
        workflow: Array.from(workflow, ([name, value]) => ({ name, value })),
      };
    },
    { readConcern: { level: "snapshot" } },
  );
}
