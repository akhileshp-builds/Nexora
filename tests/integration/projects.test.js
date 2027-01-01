import { changeSheet, readSheets } from "@/features/resources/server/sheet.service";
import { command as sheetCommand } from "@/features/resources/schemas/sheet.schema";
import { tokenParams } from "@/features/realtime/server/access.service";
import { channelName } from "@/features/realtime/contracts";
import { Outbox, ConversationGrant } from "@/features/realtime/server/outbox.model";
import { enqueue, drain } from "@/features/realtime/server/outbox.service";
import { changeTime, timesheet } from "@/features/time/server/time.service";
import { timeCommand } from "@/features/time/schemas/time.schema";
import { WorkSession, WorkEvent } from "@/features/time/server/work-session.model";
import { duration } from "@/features/time/duration";
import { executeTask } from "@/features/tasks/server/task.service";
import { taskCommands } from "@/features/tasks/schemas/task.schema";
import { it, expect, vi, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { User } from "@/features/identity/server/models/user.model";
import {
  Membership,
  Workspace,
  prepare,
} from "@/features/workspaces/server/models/workspace.model";
import {
  executeProject,
  projectDetail,
  workspaceFolders,
  progress,
} from "@/features/projects/server/project.service";
import { dashboard } from "@/features/workspaces/server/services/workspace.service";
import { Folder } from "@/features/projects/server/project-access.model";
import { roles } from "@/features/workspaces/permissions";
vi.mock("@/server/integrations/mail", () => ({ sendLink: vi.fn() }));
let db, w, b, owner, member, project;
const fields = {
  name: "Launch",
  key: "launch",
  description: "Prepare release",
  priority: "high",
  status: "active",
  visibility: "private",
  startAt: "2026-12-01",
  dueAt: "2027-01-01",
  folderId: null,
};
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri());
  await prepare();
  w = (await Workspace.create({ name: "One" })).id;
  b = (await Workspace.create({ name: "Two" })).id;
  owner = (
    await User.create({
      emailKey: "owner@example.test",
      displayName: "Owner",
      status: "active",
      verifiedAt: new Date(),
    })
  ).id;
  member = (
    await User.create({
      emailKey: "member@example.test",
      displayName: "Member",
      status: "active",
      verifiedAt: new Date(),
    })
  ).id;
  await Membership.create([
    { workspaceId: w, userId: owner, role: "owner", permissions: roles.owner },
    { workspaceId: w, userId: member, role: "member", permissions: roles.member },
    { workspaceId: b, userId: owner, role: "owner", permissions: roles.owner },
  ]);
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("creates scoped projects and rejects duplicate keys and unauthorized creation", async () => {
  await expect(executeProject(w, member, { action: "create", ...fields })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  project = (await executeProject(w, owner, { action: "create", ...fields })).id;
  await expect(executeProject(w, owner, { action: "create", ...fields })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(projectDetail(w, member, project)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(projectDetail(b, owner, project)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await dashboard(w, member)).projects).toHaveLength(0);
  expect((await projectDetail(w, owner, project)).project.createdBy).toBe(owner);
});
it("scopes project sheets and folders, archives, restores and duplicates", async () => {
  const run = (c) => changeSheet(w, owner, sheetCommand.parse({ ...c, projectId: project }));
  const create = { action: "create", name: "Demo", prototype: true, folderId: null };
  await expect(run({ ...create, folderId: b })).rejects.toMatchObject({ code: "NOT_FOUND" });
  const folder = await Folder.create({
    workspaceId: w,
    projectId: project,
    name: "Phase 13",
    nameKey: "phase13",
  });
  const ref = await run({ ...create, folderId: folder.id });
  const q = { projectId: project, id: ref.id };
  await expect(readSheets(w, member, q)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(readSheets(b, owner, q)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(readSheets(w, owner, { id: ref.id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await readSheets(w, owner, q)).columns).toHaveLength(10);
  const copy = await run({ ...ref, action: "duplicate" });
  expect(copy.id).not.toBe(ref.id);
  const archived = await run({ ...ref, action: "archive" });
  expect((await readSheets(w, owner, q)).edit).toBe(false);
  await run({ ...archived, action: "restore" });
  expect((await readSheets(w, owner, q)).history).toHaveLength(3);
});
it("pages bounded rows and rejects racing edits and permission escalation", async () => {
  const run = (user, c) => changeSheet(w, user, sheetCommand.parse({ ...c, projectId: null }));
  const ref = await run(owner, {
    action: "create",
    name: "Registry",
    folderId: null,
    prototype: false,
  });
  const q = { id: ref.id };
  const { columns } = await readSheets(w, owner, q);
  const sheet = {
    columns,
    access: "shared",
    name: "Registry",
    attachments: ["https://example.test/file"],
    folderId: null,
    rows: Array.from({ length: 53 }, (_, i) => [String(i), ""]),
  };
  const save = { ...ref, action: "save", sheet };
  await expect(
    run(member, { ...save, sheet: { ...sheet, access: "private" } }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  const results = await Promise.allSettled([run(owner, save), run(member, save)]);
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(results.find((r) => r.status === "rejected").reason.code).toBe("CONFLICT");
  expect((await readSheets(w, member, { ...q, page: 1 })).rows).toHaveLength(3);
  await expect(run(member, { ...save, sheet: { ...sheet, rows: [] } })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect((await readSheets(w, member, q)).count).toBe(53);
  const copy = await run(owner, { action: "duplicate", id: ref.id, version: 2 });
  expect((await readSheets(w, owner, { id: copy.id })).count).toBe(53);
  await run(owner, {
    ...save,
    version: 2,
    sheet: { ...sheet, name: "Restricted", access: "readonly" },
  });
  await expect(run(member, { ...save, version: 3 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await run(owner, { ...save, version: 3, sheet: { ...sheet, access: "private", rows: [] } });
  await expect(readSheets(w, member, q)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await readSheets(w, member, {})).sheets.some((r) => r._id.toString() === ref.id)).toBe(
    false,
  );
});
it("scopes subscriptions to active grants and denies cross-workspace channels", async () => {
  const channel = (kind, id) => channelName({ workspaceId: w, kind, id });
  const access = async () => (await tokenParams(w, member)).capability;
  const params = await tokenParams(w, member);
  expect(params).toMatchObject({ clientId: member, ttl: 120000 });
  expect(params.capability).toEqual({
    [channel("workspace", w)]: ["subscribe"],
    [channel("user", member)]: ["subscribe"],
  });
  await expect(tokenParams(b, member)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await tokenParams(w, owner)).capability[channel("project", project)]).toEqual([
    "subscribe",
  ]);
  const grant = await ConversationGrant.create({
    workspaceId: w,
    userId: member,
    generation: 1,
    active: true,
    conversationId: new mongoose.Types.ObjectId(),
  });
  const conversation = channel("conversation", String(grant.conversationId));
  expect((await access())[conversation]).toEqual(["subscribe"]);
  expect((await tokenParams(w, owner)).capability[conversation]).toBeUndefined();
  grant.active = false;
  await grant.save();
  expect((await access())[conversation]).toBeUndefined();
  await Membership.updateOne({ workspaceId: w, userId: member }, { $set: { status: "suspended" } });
  await expect(access()).rejects.toMatchObject({ code: "NOT_FOUND" });
  await Membership.updateOne({ workspaceId: w, userId: member }, { $set: { status: "active" } });
});
it("serializes task writes and enforces independent approval without partial writes", async () => {
  const projectId = (
    await executeProject(w, owner, { action: "create", ...fields, key: "TSK", name: "Task test" })
  ).id;
  const run = (user, c) => executeTask(w, user, taskCommands.parse({ projectId, ...c }));
  const fieldsForTask = {
    title: "Ship",
    description: "**Ready**",
    type: "Feature",
    priority: "High",
    blocked: false,
    start: null,
    due: null,
    hours: 2,
    labels: [],
    parent: null,
    dependencies: [],
    attachments: [],
    assignee: member,
    reviewer: owner,
  };
  const create = { action: "create", fields: fieldsForTask };
  await expect(run(owner, create)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await executeProject(w, owner, {
    action: "member",
    projectId,
    userId: member,
    role: "contributor",
  });
  const keys = await Promise.all([run(owner, create), run(owner, create)]);
  expect(new Set(keys.map((x) => x.key)).size).toBe(2);
  const read = () => projectDetail(w, owner, projectId);
  const first = (await read()).tasks[0];
  const target = { taskId: first._id, version: 1 };
  async function unchanged(user, c, code) {
    const before = await read();
    await expect(run(user, c)).rejects.toMatchObject({ code });
    const after = await read();
    expect(after.tasks).toEqual(before.tasks);
    expect(after.activity).toEqual(before.activity);
    expect(after.comments).toEqual(before.comments);
  }
  await unchanged(
    member,
    { ...target, action: "edit", fields: { ...fieldsForTask, assignee: owner, reviewer: null } },
    "FORBIDDEN",
  );
  await unchanged(member, { ...target, action: "move", status: "Done" }, "FORBIDDEN");
  expect(() =>
    taskCommands.parse({ ...create, projectId, fields: { ...fieldsForTask, reviewer: member } }),
  ).toThrow();
  const edit = { ...target, action: "edit", fields: { ...fieldsForTask, title: "Updated" } };
  const races = await Promise.allSettled([
    run(member, edit),
    run(owner, { ...edit, fields: { ...fieldsForTask, title: "Other" } }),
  ]);
  expect(races.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(races.find((r) => r.status === "rejected").reason.code).toBe("CONFLICT");
  await unchanged(member, edit, "CONFLICT");
  const move = (version, status, index) => ({ ...target, action: "move", status, version, index });
  await run(member, move(2, "Backlog", 1));
  expect((await read()).tasks[1]._id).toBe(first._id);
  await run(member, move(3, "To Do"));
  await run(member, move(4, "In Progress"));
  await run(member, move(5, "Review"));
  await unchanged(member, move(6, "Done"), "FORBIDDEN");
  await unchanged(
    owner,
    { ...target, action: "reviewer", version: 6, reviewer: member },
    "FORBIDDEN",
  );
  await unchanged(
    owner,
    { ...target, action: "reviewer", version: 6, reviewer: owner },
    "FORBIDDEN",
  );
  await unchanged(owner, move(6, "In Progress"), "INVALID_REQUEST");
  await run(owner, { ...move(6, "In Progress"), reason: "Revise" });
  await run(member, move(7, "Review"));
  await run(owner, move(8, "Done"));
  await run(member, {
    ...target,
    version: 9,
    action: "comment",
    body: "Thanks",
    mentions: [owner],
  });
  expect((await read()).comments[0].mentions).toEqual([owner]);
  expect((await dashboard(w, owner)).projects.find((p) => p._id === projectId).progress).toBe(50);
});
it("serializes competing timers, recovers state and audits approved interval changes", async () => {
  const projectId = (
    await executeProject(w, owner, { action: "create", ...fields, key: "TIM", name: "Tracked" })
  ).id;
  const command = (action, values = {}) => ({ action, requestId: crypto.randomUUID(), ...values });
  const run = (c, user = member) => changeTime(w, user, timeCommand.parse(c));
  const start = command("check-in", { projectId, taskId: null });
  await expect(run(start)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await executeProject(w, owner, {
    action: "member",
    projectId,
    userId: member,
    role: "contributor",
  });
  await expect(
    run({ ...start, taskId: new mongoose.Types.ObjectId().toString() }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  const tabs = await Promise.allSettled([
    run(start),
    run({ ...start, requestId: crypto.randomUUID() }),
  ]);
  expect(tabs.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(tabs.find((r) => r.status === "rejected").reason.code).toBe("CONFLICT");
  const { sessionId } = tabs.find((r) => r.status === "fulfilled").value;
  const target = { sessionId: String(sessionId), version: 1 };
  const range = {
    start: new Date(Date.now() - 86400000).toISOString(),
    end: new Date(Date.now() + 86400000).toISOString(),
  };
  const read = () => timesheet(w, member, range);
  expect((await read()).current.state).toBe("Working");
  await expect(run(command("resume", target))).rejects.toMatchObject({ code: "CONFLICT" });
  await expect(run(command("pause", target), owner)).rejects.toMatchObject({ code: "NOT_FOUND" });
  const pause = command("pause", target);
  const double = await Promise.all([run(pause), run(pause)]);
  expect(double[0]).toEqual(double[1]);
  target.version++;
  await expect(run(command("pause", target))).rejects.toMatchObject({ code: "CONFLICT" });
  await expect(run({ ...start, requestId: crypto.randomUUID() })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await run(command("resume", target));
  target.version++;
  await run(command("pause", target));
  target.version++;
  const paused = (await read()).current;
  expect(paused.state).toBe("Paused");
  expect(paused.intervals).toHaveLength(2);
  for (const summary of [undefined, "   "]) {
    const bad = command("checkout", { ...target, summary });
    expect(timeCommand.safeParse(bad).success).toBe(false);
    await expect(changeTime(w, member, bad)).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  }
  expect((await read()).current).toEqual(paused);
  const checkout = command("checkout", {
    ...target,
    summary: "Reviewed launch checklist",
    blockers: "Waiting",
    nextSteps: "Publish",
  });
  const closed = await Promise.all([run(checkout), run(checkout)]);
  expect(closed[0]).toEqual(closed[1]);
  await expect(run({ ...checkout, requestId: crypto.randomUUID() })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  const sheet = await read();
  expect(sheet.current).toBeNull();
  expect(sheet.rows).toHaveLength(1);
  expect(sheet.rows[0].intervals).toEqual(paused.intervals);
  expect(duration(paused.intervals, Date.now() + 60000)).toBe(
    duration(sheet.rows[0].intervals, Date.now()),
  );
  expect((await WorkEvent.find({ sessionId }).sort({ version: 1 })).map((e) => e.action)).toEqual([
    "check-in",
    "pause",
    "resume",
    "pause",
    "checkout",
  ]);
  target.version++;
  const first = paused.intervals[0];
  const fix = command("correct", {
    ...target,
    index: 0,
    start: new Date(+first.start - 60000).toISOString(),
    end: first.end.toISOString(),
    reason: "Preparation",
  });
  await run(fix);
  expect((await read()).rows[0].intervals).toEqual(paused.intervals);
  target.version++;
  const approve = command("decide", { ...target, approve: true });
  await expect(run(approve)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await run(approve, owner);
  const corrected = await WorkSession.findById(sessionId).lean();
  expect(corrected.corrections[0].status).toBe("Approved");
  expect(corrected.corrections[0].before).toEqual(first);
  expect(+corrected.intervals[0].start).toBe(+first.start - 60000);
  const again = await run({ ...start, requestId: crypto.randomUUID() });
  expect(String(again.sessionId)).not.toBe(target.sessionId);
  await run(
    command("checkout", { sessionId: String(again.sessionId), version: 1, summary: "Published" }),
  );
  await expect(
    run({ ...fix, version: 7, end: new Date().toISOString(), requestId: crypto.randomUUID() }),
  ).rejects.toMatchObject({ code: "CONFLICT" });
}, 15000);
it("assigns members, permits read and rejects edits, updates and archives", async () => {
  await executeProject(w, owner, {
    action: "member",
    projectId: project,
    userId: member,
    role: "viewer",
  });
  const detail = await projectDetail(w, member, project);
  expect(detail.role).toBe("viewer");
  const channel = channelName({ workspaceId: w, kind: "project", id: project });
  expect((await tokenParams(w, member)).capability[channel]).toEqual(["subscribe"]);
  expect(detail.members.find((m) => m.userId === member).joinedAt).toBeTruthy();
  const edit = {
    action: "edit",
    projectId: project,
    version: detail.project.version,
    ...fields,
    name: "Updated",
    managerId: owner,
  };
  await expect(executeProject(w, member, edit)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await executeProject(w, owner, edit);
  let p = (await projectDetail(w, owner, project)).project;
  expect(p.name).toBe("Updated");
  await executeProject(w, owner, { action: "archive", projectId: project, version: p.version });
  p = (await projectDetail(w, owner, project)).project;
  expect(p.archivedAt).toBeTruthy();
  await executeProject(w, owner, { action: "restore", projectId: project, version: p.version });
  expect((await projectDetail(w, owner, project)).project.archivedAt).toBeNull();
  await executeProject(w, owner, {
    action: "member",
    projectId: project,
    userId: member,
    role: "remove",
  });
  expect((await tokenParams(w, member)).capability[channel]).toBeUndefined();
  await expect(projectDetail(w, member, project)).rejects.toMatchObject({ code: "NOT_FOUND" });
});
it("rolls back outbox writes and retries delivery with stable IDs and exclusive leases", async () => {
  const events = await Outbox.find().lean();
  expect(events.map((r) => r.event.type)).toEqual(
    expect.arrayContaining([
      "task.created",
      "task.assigned",
      "task.updated",
      "work-session.updated",
      "project.updated",
    ]),
  );
  await expect(
    mongoose.connection.transaction(async (session) => {
      await enqueue(session, "member.joined", w, "workspace");
      throw new Error("abort");
    }),
  ).rejects.toThrow("abort");
  expect(await Outbox.countDocuments()).toBe(events.length);
  const fail = vi.fn().mockRejectedValue(new Error("offline"));
  expect(await drain(fail, { limit: 1 })).toEqual({ delivered: 0, failed: 1 });
  expect(fail).toHaveBeenCalledOnce();
  const [channel, event] = fail.mock.calls[0];
  expect(event.payload).toEqual({});
  await Outbox.updateOne({ _id: event.eventId }, { $set: { availableAt: new Date(0) } });
  const send = vi.fn().mockResolvedValue(undefined);
  await Promise.all([drain(send, { limit: 100 }), drain(send, { limit: 100 })]);
  expect(send).toHaveBeenCalledWith(channel, event);
  expect(send.mock.calls).toHaveLength(events.length);
  expect(new Set(send.mock.calls.map(([, e]) => e.eventId)).size).toBe(events.length);
  expect(await Outbox.countDocuments({ deliveredAt: null })).toBe(0);
}, 15000);
it("nests folders and rejects cycles, foreign parents and unauthorized moves", async () => {
  const input = { action: "folder", projectId: null, folderId: null, parentId: null, name: "Root" };
  await executeProject(w, owner, input);
  const root = (await workspaceFolders(w, owner))[0]._id;
  await executeProject(w, owner, { ...input, parentId: root, name: "Child" });
  const child = (await Folder.findOne({ workspaceId: w, name: "Child" })).id;
  await expect(
    executeProject(w, owner, { ...input, folderId: root, parentId: child }),
  ).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  await expect(executeProject(b, owner, { ...input, parentId: root })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(executeProject(w, member, { ...input, folderId: child })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await executeProject(w, owner, { ...input, projectId: project, name: "Resources" });
  await executeProject(w, owner, {
    action: "milestone",
    projectId: project,
    milestoneId: null,
    name: "Release",
    dueAt: "2027-01-01",
    complete: false,
  });
  expect((await projectDetail(w, owner, project)).milestones).toHaveLength(1);
  expect(progress(3, 4)).toBe(75);
  expect(progress(0, 0)).toBeNull();
});
