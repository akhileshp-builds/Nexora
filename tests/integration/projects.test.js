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
it("assigns members, permits read and rejects edits, updates and archives", async () => {
  await executeProject(w, owner, {
    action: "member",
    projectId: project,
    userId: member,
    role: "viewer",
  });
  const detail = await projectDetail(w, member, project);
  expect(detail.role).toBe("viewer");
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
  await expect(projectDetail(w, member, project)).rejects.toMatchObject({ code: "NOT_FOUND" });
});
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
