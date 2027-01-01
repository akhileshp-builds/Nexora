import { it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { report } from "@/features/reports/server/report.service";
import { reportQuery } from "@/features/reports/schemas/report.schema";
import { windowFor } from "@/features/reports/server/scope";
import { User } from "@/features/identity/server/models/user.model";
import {
  Membership,
  Workspace,
  prepare,
} from "@/features/workspaces/server/models/workspace.model";
import { Project } from "@/features/projects/server/project.model";
import {
  ProjectActivity,
  ProjectMembership,
  Milestone,
} from "@/features/projects/server/project-access.model";
import { Task } from "@/features/tasks/server/task.model";
import { WorkSession } from "@/features/time/server/work-session.model";
let db, w, a, b, p, hidden;
const now = new Date("2026-03-12T12:00Z");
const range = { from: "2026-03-08", to: "2026-03-08", zone: "America/New_York" };
const read = (q = {}, user = a) => report(w, user, reportQuery.parse({ ...range, ...q }), now);
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri());
  await prepare();
  w = (await Workspace.create({ name: "Test" })).id;
  async function person(displayName, role) {
    const u = await User.create({
      displayName,
      emailKey: displayName + "@example.test",
      status: "active",
    });
    await Membership.create({ workspaceId: w, userId: u.id, role });
    return u.id;
  }
  a = await person("Alice", "owner");
  b = await person("Bob", "member");
  const project = (key, leadId) =>
    Project.create({
      key,
      name: key,
      workspaceId: w,
      leadId,
      createdBy: leadId,
      generation: 1,
      status: "active",
      visibility: "workspace",
    });
  p = (await project("Example", a)).id;
  hidden = (await project("Other", b)).id;
  const scope = { workspaceId: w, projectId: p };
  await ProjectMembership.create({ ...scope, userId: b, role: "contributor", generation: 1 });
  const task = (key, more) =>
    Task.create({ ...scope, key, title: key, assignee: b, priority: "High", ...more });
  const complete = async (key, date, due) =>
    task(key, { status: "Done", completedAt: date, due, hours: 4 });
  const t = await complete("A", "2026-03-09T03:59Z", "2026-03-08");
  await complete("B", "2026-03-08T05:00Z", "2026-03-07");
  await complete("C", "2026-03-09T04:00Z", "2026-03-08");
  await complete("D", "2026-03-08T09:00Z", null);
  await task("E", { blocked: true, due: "2026-03-09", hours: 3 });
  await task("F", { assignee: null });
  await task("G", { type: "Subtask" });
  await task("H", { projectId: hidden });
  await Milestone.create([
    { ...scope, name: "One", completedAt: now },
    { ...scope, name: "Two" },
  ]);
  const stamp = "2026-03-08T11:00Z";
  await ProjectActivity.create([
    { ...scope, actorId: a, createdAt: stamp, event: "A · Review → Done" },
    { ...scope, actorId: a, createdAt: stamp, event: "A · Review → In Progress · redo" },
    ...Array.from({ length: 2 }, () => ({
      ...scope,
      actorId: a,
      createdAt: stamp,
      taskKey: "A",
      transition: "Done → To Do",
      event: "reopen",
    })),
  ]);
  await WorkSession.create({
    ...scope,
    userId: b,
    taskId: t.id,
    checkInAt: "2026-03-08T04:00Z",
    checkoutAt: "2026-03-08T09:00Z",
    state: "Completed",
    open: false,
    intervals: [
      { start: "2026-03-08T04:00Z", end: "2026-03-08T06:00Z" },
      { start: "2026-03-08T07:00Z", end: "2026-03-08T09:00Z" },
    ],
  });
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("clips DST days and honors inclusive local dates", () => {
  const { start, end } = windowFor(range, now);
  expect(+end - +start).toBe(23 * 3600000);
  const fall = windowFor({ ...range, from: "2026-11-01", to: "2026-11-01" }, now);
  expect(+fall.end - +fall.start).toBe(25 * 3600000);
  expect(reportQuery.safeParse({ ...range, zone: "Nonsense" }).success).toBe(false);
});
it("reconciles task, review, milestone and time totals from scoped records", async () => {
  const data = await read();
  expect(data.summary).toMatchObject({
    projects: 1,
    activeProjects: 1,
    total: 6,
    assigned: 5,
    completed: 3,
    dated: 2,
    onTime: 1,
    punctuality: 50,
    pending: 2,
    blocked: 1,
    overdue: 1,
    progress: 66.7,
    milestoneRate: 50,
    accepted: 1,
    returned: 1,
    acceptance: 50,
    reopened: 1,
    active: 3,
    paused: 1,
    planned: 4,
    actual: 4,
    paired: 1,
  });
  expect(data.daily).toEqual([{ date: range.from, completed: 3 }]);
  expect(data.people.find((x) => x.name === "Bob")).toMatchObject({ completed: 3, active: 3 });
  expect((await read({ status: "Backlog", member: b, priority: "High" })).summary).toMatchObject({
    pending: 1,
    active: 0,
    completed: 0,
  });
});
it("denies other employees, inaccessible projects and stale grants", async () => {
  await expect(read({ member: a }, b)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(read({ project: hidden })).rejects.toMatchObject({ code: "NOT_FOUND" });
  const data = await read({ project: p }, b);
  expect(data.people.map((x) => x.name)).toEqual(["Bob"]);
  expect(data.memberOptions.map((x) => x.id)).toEqual([b]);
  await ProjectMembership.updateOne(
    { workspaceId: w, projectId: p, userId: b },
    { $inc: { generation: 1 } },
  );
  await expect(read({ project: p }, b)).rejects.toMatchObject({ code: "NOT_FOUND" });
});
it("returns null rates and no employee activity on empty scopes", async () => {
  const data = await read({ project: hidden }, b);
  expect(data.summary).toMatchObject({
    completed: 0,
    acceptance: null,
    punctuality: null,
    planned: null,
    actual: null,
    active: 0,
  });
  const empty = await read({ priority: "Lowest" });
  expect(empty.summary.progress).toBeNull();
  expect(empty.summary.remaining).toBeNull();
});
it("caps open work and pauses at the as-of instant and excludes archived projects", async () => {
  const scope = { workspaceId: w, userId: b, projectId: hidden };
  await WorkSession.create({
    ...scope,
    state: "Paused",
    open: true,
    checkInAt: "2026-03-12T09:30Z",
    intervals: [{ start: "2026-03-12T09:30Z", end: "2026-03-12T10:00Z" }],
  });
  const day = { from: "2026-03-12", to: "2026-03-12", zone: "Asia/Kolkata", project: hidden };
  expect((await read(day, b)).summary).toMatchObject({ active: 0.5, paused: 2, open: 1 });
  await Project.updateOne({ _id: hidden }, { $set: { archivedAt: now } });
  await expect(read(day, b)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await read({}, b)).projects).toEqual([]);
});
