import { executeProject, projectDetail } from "@/features/projects/server/project.service";
import { projectCommands } from "@/features/projects/schemas/project.schema";
import { executeTask } from "@/features/tasks/server/task.service";
import { taskCommands } from "@/features/tasks/schemas/task.schema";
import { changeSheet, readSheets } from "@/features/resources/server/sheet.service";
import { command as sheetCommand } from "@/features/resources/schemas/sheet.schema";
import { listNotifications } from "@/features/notifications/server/notification.service";
import { it, expect, vi, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { User, ensureIndexes } from "@/features/identity/server/models/user.model";
import { signup, redeem } from "@/features/identity/server/services/account.service";
import { sendLink } from "@/server/integrations/mail";
import {
  Membership,
  Invitation,
  AuditLog,
} from "@/features/workspaces/server/models/workspace.model";
import {
  listSpaces,
  createSpace,
  execute,
  dashboard,
} from "@/features/workspaces/server/services/workspace.service";
import { roles } from "@/features/workspaces/permissions";
vi.mock("@/server/integrations/mail", () => ({ sendLink: vi.fn() }));
let db, owner, admin, member, a, b;
async function user(name, fields = {}) {
  return User.create({
    emailKey: name + "@example.test",
    displayName: name,
    status: "active",
    verifiedAt: new Date(),
    ...fields,
  });
}
const access = (role) => ({ role, permissions: roles[role] });
const target = (action, m) => ({ action, id: m.id, version: m.version });
const add = (workspaceId, userId, role) =>
  Membership.create({ workspaceId, userId, ...access(role) });
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri(), { autoIndex: false });
  await ensureIndexes();
  owner = await user("owner", { role: "owner", workspaceId: new mongoose.Types.ObjectId() });
  admin = await user("admin");
  member = await user("member");
  a = String((await listSpaces(owner.id)).spaces[0]._id);
  b = await createSpace(owner.id, "Other");
  await add(a, admin.id, "admin");
  await add(a, member.id, "member");
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("scopes dashboard projects to active leads and limits creation", async () => {
  const command = { action: "project", name: "Launch" };
  await expect(execute(a, member.id, command)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await execute(a, admin.id, command);
  await expect(execute(a, admin.id, command)).rejects.toMatchObject({ code: "CONFLICT" });
  expect((await dashboard(a, admin.id)).projects.map((p) => p.name)).toEqual(["Launch"]);
  expect((await dashboard(a, owner.id)).projects).toHaveLength(0);
  expect((await dashboard(b, owner.id)).projects).toHaveLength(0);
});
it("denies horizontal, cross-tenant and vertical access", async () => {
  const peer = await user("peer");
  const other = await add(b, peer.id, "member");
  const same = await add(a, peer.id, "admin");
  await expect(dashboard(b, admin.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(execute(a, admin.id, target("remove", other))).rejects.toMatchObject({
    code: "CONFLICT",
  });
  await expect(execute(a, admin.id, target("suspend", same))).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  await expect(createSpace(member.id, "Forbidden")).rejects.toMatchObject({ code: "FORBIDDEN" });
  for (const [actor, role] of [
    [member, "viewer"],
    [admin, "admin"],
    [admin, "owner"],
  ]) {
    await expect(
      execute(a, actor.id, { action: "invite", email: "blocked@example.test", ...access(role) }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  }
  await expect(
    execute(a, admin.id, {
      action: "invite",
      email: "blocked@example.test",
      role: "viewer",
      permissions: ["edit"],
    }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
});
it("protects owner, applies role changes and rejects stale edits", async () => {
  const first = await Membership.findOne({ workspaceId: a, userId: owner.id });
  await expect(execute(a, owner.id, target("remove", first))).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  const m = await Membership.findOne({ workspaceId: a, userId: member.id });
  const edit = { ...target("edit", m), ...access("manager") };
  await expect(execute(a, member.id, edit)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await execute(a, admin.id, edit);
  expect(
    (await listNotifications(a, member.id)).items.filter((n) => n.type === "permission"),
  ).toHaveLength(1);
  expect((await dashboard(a, member.id)).actor.role).toBe("manager");
  await expect(execute(a, admin.id, edit)).rejects.toMatchObject({ code: "CONFLICT" });
  await execute(a, admin.id, { action: "suspend", id: m.id, version: 2 });
  await expect(dashboard(a, member.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await execute(a, admin.id, { action: "restore", id: m.id, version: 3 });
  await execute(a, admin.id, { action: "remove", id: m.id, version: 4 });
  await expect(dashboard(a, member.id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(await AuditLog.countDocuments({ workspaceId: a, event: "edit" })).toBe(1);
});
it("rotates, cancels, expires and accepts invitations exactly once", async () => {
  const person = await user("existing");
  const cmd = { action: "invite", email: person.emailKey, ...access("viewer") };
  const pending = () =>
    Invitation.findOne({ workspaceId: a, emailKey: person.emailKey, status: "pending" });
  await execute(a, admin.id, cmd);
  await expect(execute(a, admin.id, cmd)).rejects.toMatchObject({ code: "CONFLICT" });
  const first = await pending();
  await execute(a, admin.id, target("resend", first));
  const next = await pending();
  expect(next.digest).not.toBe(first.digest);
  await execute(a, admin.id, target("cancel", next));
  await expect(execute(a, person.id, target("accept", next))).rejects.toMatchObject({
    code: "INVALID_LINK",
  });
  await execute(a, admin.id, cmd);
  const expired = await pending();
  await Invitation.updateOne({ _id: expired._id }, { expiresAt: new Date(0) });
  await expect(execute(a, person.id, target("accept", expired))).rejects.toMatchObject({
    code: "INVALID_LINK",
  });
  await execute(a, admin.id, cmd);
  const accept = target("accept", await pending());
  await expect(execute(a, member.id, accept)).rejects.toMatchObject({ code: "INVALID_LINK" });
  const results = await Promise.allSettled([1, 2].map(() => execute(a, person.id, accept)));
  expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(await Membership.countDocuments({ workspaceId: a, userId: person.id })).toBe(1);
  await expect(execute(a, admin.id, cmd)).rejects.toMatchObject({ code: "CONFLICT" });
  expect((await dashboard(a, person.id)).team).toHaveLength(1);
}, 30000);
it("requires verified signup and explicit acceptance for a new employee", async () => {
  const email = "fresh@example.test";
  await execute(a, admin.id, { action: "invite", email, ...access("member") });
  const token = sendLink.mock.calls.at(-1)[2];
  expect(
    await signup({ email, token, displayName: "Fresh", password: "synthetic password 123" }),
  ).toBe(true);
  const person = await User.findOne({ emailKey: email });
  await expect(listSpaces(person.id)).rejects.toMatchObject({ code: "UNAUTHENTICATED" });
  await redeem({ token: sendLink.mock.calls.at(-1)[2] }, "verify");
  const data = await listSpaces(person.id);
  expect(data.spaces).toHaveLength(0);
  await execute(a, person.id, { action: "accept", id: String(data.invites[0]._id), version: 1 });
  expect((await listSpaces(person.id)).spaces).toHaveLength(1);
}, 20000);

it("hands an admin-created project to a manager and verifies the invited employee's work", async () => {
  const email = "journey@example.test";
  await execute(a, admin.id, { action: "invite", email, ...access("viewer") });
  const token = sendLink.mock.calls.at(-1)[2];
  expect(
    await signup({ email, token, displayName: "Journey", password: "synthetic employee password" }),
  ).toBe(true);
  expect(await redeem({ token: sendLink.mock.calls.at(-1)[2] }, "verify")).toBe(true);
  const employee = (await User.findOne({ emailKey: email })).id;
  const invitation = (await listSpaces(employee)).invites[0];
  await execute(a, employee, {
    action: "accept",
    id: String(invitation._id),
    version: invitation.version,
  });
  const grant = await Membership.findOne({ workspaceId: a, userId: employee });
  await execute(a, admin.id, { ...target("edit", grant), ...access("member") });
  expect((await dashboard(a, employee)).actor).toMatchObject(access("member"));
  const manager = (await user("lead")).id;
  await add(a, manager, "manager");
  const project = (id, c) => executeProject(a, id, projectCommands.parse(c));
  const fields = {
    name: "Operations",
    key: "ops",
    description: "",
    startAt: null,
    dueAt: null,
    priority: "high",
    status: "active",
    visibility: "private",
    folderId: null,
  };
  const create = { action: "create", ...fields };
  await expect(project(manager, create)).rejects.toMatchObject({ code: "FORBIDDEN" });
  const projectId = (await project(admin.id, create)).id;
  await project(admin.id, { ...fields, action: "edit", projectId, managerId: manager, version: 1 });
  await project(manager, { action: "member", projectId, userId: employee, role: "contributor" });
  const task = (userId, c) => executeTask(a, userId, taskCommands.parse({ ...c, projectId }));
  await task(manager, {
    action: "create",
    fields: {
      title: "Release",
      description: "",
      type: "Task",
      priority: "High",
      assignee: employee,
      reviewer: manager,
      blocked: false,
      start: null,
      due: null,
      hours: 1,
      labels: [],
      parent: null,
      dependencies: [],
      attachments: [],
    },
  });
  const read = async () => (await projectDetail(a, employee, projectId)).tasks[0];
  const initial = await read();
  expect(initial).toMatchObject({ assignee: employee, priority: "High" });
  expect(
    (await listNotifications(a, employee)).items.some((n) => String(n.taskId) === initial._id),
  ).toBe(true);
  for (const status of ["To Do", "In Progress", "Review", "Done"]) {
    const { version } = await read();
    await task(status === "Done" ? manager : employee, {
      action: "move",
      taskId: initial._id,
      status,
      version,
    });
    expect((await read()).status).toBe(status);
  }
  const write = (c) => changeSheet(a, employee, sheetCommand.parse({ projectId, ...c }));
  const ref = await write({ action: "create", name: "Links", prototype: false, folderId: null });
  const query = { projectId, id: ref.id };
  const { columns } = await readSheets(a, employee, query);
  const rows = [["Prototype", "https://example.test/"]];
  await write({
    ...ref,
    action: "save",
    sheet: { name: "Links", columns, folderId: null, access: "shared", attachments: [], rows },
  });
  expect((await readSheets(a, manager, query)).rows).toEqual(rows);
}, 30000);
