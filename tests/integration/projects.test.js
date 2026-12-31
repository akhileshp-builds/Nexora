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
