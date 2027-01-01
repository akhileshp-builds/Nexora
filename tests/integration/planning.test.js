import { it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { User } from "@/features/identity/server/models/user.model";
import {
  Membership,
  Workspace,
  prepare,
} from "@/features/workspaces/server/models/workspace.model";
import { executeProject, projectDetail } from "@/features/projects/server/project.service";
import { projectCommands } from "@/features/projects/schemas/project.schema";
import { executeTask } from "@/features/tasks/server/task.service";
import { taskCommands } from "@/features/tasks/schemas/task.schema";
import { Task } from "@/features/tasks/server/task.model";
import { calendar } from "@/features/planning/server/calendar.service";
import { calendarQuery } from "@/features/planning/schemas/planning.schema";
import { Sprint } from "@/features/planning/server/sprint.model";
import { Announcement, Notification } from "@/features/notifications/server/notification.model";
import { scheduledNotifications } from "@/features/notifications/server/notification.service";
import { report } from "@/features/reports/server/report.service";
let db, w, a, b, p, other, x, y;
const date = "2026-03-08",
  today = new Date().toISOString().slice(0, 10);
const plan = {
  action: "sprint-create",
  name: "First",
  goal: "Ship",
  start: date,
  end: "2026-03-10",
};
const snapshot = () => projectDetail(w, a, p);
async function send(command, user = a) {
  const { project } = await snapshot();
  return executeProject(
    w,
    user,
    projectCommands.parse({ projectId: p, version: project.version, ...command }),
  );
}
const fields = () => ({
  title: "First",
  description: "",
  type: "Task",
  priority: "High",
  blocked: false,
  assignee: a,
  reviewer: null,
  start: date,
  due: date,
  hours: 1,
  labels: [],
  attachments: [],
  parent: null,
  dependencies: [],
});
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri());
  await prepare();
  w = (await Workspace.create({ name: "Planning" })).id;
  async function add(name, role) {
    const user = await User.create({
      displayName: name,
      emailKey: name + "@example.test",
      status: "active",
    });
    await Membership.create({ workspaceId: w, userId: user.id, role });
    return user.id;
  }
  a = await add("Owner", "owner");
  b = await add("Other", "member");
  async function create(name) {
    return (
      await executeProject(w, a, {
        action: "create",
        name,
        visibility: "private",
        startAt: date,
        dueAt: "2026-03-10",
      })
    ).id;
  }
  p = await create("One");
  other = await create("Two");
  const scope = { workspaceId: w, projectId: p };
  x = await Task.create({ ...scope, ...fields(), key: "A" });
  y = await Task.create({ ...scope, ...fields(), title: "Second", key: "B", dependencies: [x.id] });
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("validates ranges, review dates and project-local dependency cycles", async () => {
  expect(
    projectCommands.safeParse({ ...plan, projectId: p, version: 1, end: "2026-03-07" }).success,
  ).toBe(false);
  expect(calendarQuery.safeParse({ from: today, to: "2020-01-01", zone: "UTC" }).success).toBe(
    false,
  );
  const edit = { action: "edit", taskId: x.id, projectId: p, version: 1 };
  for (const f of [
    { due: "2026-03-07" },
    { reviewDate: "2026-03-09", reviewer: b },
    { dependencies: [y.id, y.id] },
  ])
    expect(taskCommands.safeParse({ ...edit, fields: { ...fields(), ...f } }).success).toBe(false);
  for (const id of [x.id, y.id, other])
    await expect(
      executeTask(w, a, { ...edit, fields: { ...fields(), dependencies: [id] } }),
    ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  expect((await Task.findById(x.id)).version).toBe(1);
  await executeTask(w, a, { ...edit, fields: { ...fields(), due: "2026-03-10" } });
  expect((await Task.findById(y.id)).due).toBe(date);
});
it("filters calendar dates and limits unpublished news to administrators", async () => {
  await executeProject(w, a, {
    action: "milestone",
    projectId: p,
    name: "Checkpoint",
    dueAt: date,
    complete: false,
  });
  await Announcement.create({
    workspaceId: w,
    title: "Local news",
    author: a,
    publishAt: new Date("2026-03-09T03:59Z"),
  });
  const q = { from: date, to: date, zone: "America/New_York" };
  expect((await calendar(w, b, q)).items).toEqual([]);
  expect((await calendar(w, a, q)).items.map((i) => i.kind)).toEqual(
    expect.arrayContaining(["Milestone", "Start", "Scheduled", "Deadline"]),
  );
  expect(
    (await calendar(w, a, { ...q, zone: "UTC" })).items.some((i) => i.kind === "Scheduled"),
  ).toBe(false);
});
it("checks scheduling authority, freezes velocity and carries unfinished work once", async () => {
  await expect(send(plan, b)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await executeProject(w, a, { action: "member", projectId: p, userId: b, role: "contributor" });
  await expect(send(plan, b)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await send(plan);
  await send({ ...plan, name: "Next" });
  const first = await Sprint.findOne({ projectId: p, name: "First" }),
    next = await Sprint.findOne({ projectId: p, name: "Next" });
  const assign = {
    action: "sprint-assign",
    sprintId: first.id,
    include: true,
    taskId: x.id,
    taskVersion: 2,
  };
  await send(assign);
  await expect(send(assign)).rejects.toMatchObject({ code: "CONFLICT" });
  await send({ ...assign, taskId: y.id, taskVersion: 1 });
  await send({ action: "sprint-start", sprintId: first.id });
  await expect(send({ action: "sprint-start", sprintId: next.id })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await Task.updateOne({ _id: x.id }, { $set: { status: "Done", completedAt: new Date() } });
  const finish = { action: "sprint-complete", sprintId: first.id, carryTo: next.id };
  await expect(send({ ...finish, carryTo: other })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await send(finish);
  await expect(send(finish)).rejects.toMatchObject({ code: "CONFLICT" });
  expect((await Sprint.findById(first.id)).toObject()).toMatchObject({
    initial: 2,
    total: 2,
    done: 1,
  });
  expect(String((await Task.findById(y.id)).sprintId)).toBe(next.id);
  await Task.updateOne({ _id: x.id }, { $set: { status: "To Do" } });
  expect(
    (await report(w, a, { from: today, to: today, zone: "UTC" }, new Date(Date.now() + 1000)))
      .sprints[0],
  ).toMatchObject({ velocity: 1, progress: 50, carry: 1 });
  await send({ action: "sprint-start", sprintId: next.id });
  await send({ action: "sprint-complete", sprintId: next.id, carryTo: null });
  expect((await Task.findById(y.id)).sprintId).toBeUndefined();
});
it("routes review and deadline reminders once per recipient", async () => {
  await Task.updateOne({ _id: y.id }, { $set: { reviewer: b, reviewDate: today, due: today } });
  await scheduledNotifications();
  await scheduledNotifications();
  expect(
    await Notification.countDocuments({ taskId: y.id, userId: b, title: "Upcoming review" }),
  ).toBe(1);
  expect(
    await Notification.countDocuments({ taskId: y.id, userId: a, title: "Upcoming deadline" }),
  ).toBe(1);
  expect(
    (await calendar(w, b, { from: today, to: today, zone: "UTC" })).items.some(
      (i) => i.kind === "Review",
    ),
  ).toBe(true);
});
