import { it, expect, beforeAll, afterAll } from "vitest";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { User } from "@/features/identity/server/models/user.model";
import {
  Membership,
  Workspace,
  prepare,
} from "@/features/workspaces/server/models/workspace.model";
import { Project } from "@/features/projects/server/project.model";
import { ProjectActivity, Folder } from "@/features/projects/server/project-access.model";
import { Sheet, SheetRow } from "@/features/resources/server/sheet.model";
import { WorkSession, WorkEvent } from "@/features/time/server/work-session.model";
import { Task } from "@/features/tasks/server/task.model";
import { Direct } from "@/features/chat/server/chat.model";
import { discovery, personalize } from "@/features/discovery/server/library.service";
let db, w, a, b, project, sheet, task;
const link = "https://example.test/vault";
const read = (view, user = a, extra = {}) => discovery(w, user, { view, page: 0, ...extra });
const find = (q, user = a, page = 0) => read("search", user, { q, page });
const write = (action, target, enabled = true) => personalize(w, a, { action, target, enabled });
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri());
  await prepare();
  w = (await Workspace.create({ name: "Example" })).id;
  async function person(displayName, role) {
    const u = await User.create({
      displayName,
      emailKey: displayName + "@example.test",
      status: "active",
    });
    await Membership.create({
      workspaceId: w,
      userId: u.id,
      role,
      permissions: role === "owner" ? ["directory"] : [],
    });
    return u.id;
  }
  a = await person("Alice", "owner");
  b = await person("Bob", "viewer");
  project = await Project.create({
    workspaceId: w,
    name: "Vault",
    key: "vault",
    leadId: a,
    generation: 1,
    createdBy: a,
    visibility: "private",
  });
  const scope = { workspaceId: w, projectId: project.id };
  sheet = await Sheet.create({
    ...scope,
    access: "shared",
    creator: a,
    generation: 1,
    name: "Vault registry",
    archived: false,
    columns: [{ type: "url" }],
  });
  await SheetRow.create({ ...scope, sheetId: sheet.id, values: [link], position: 0 });
  task = await Task.create({ ...scope, key: "V-1", title: "Vault task" });
  await Folder.create({ ...scope, name: "Vault folder", nameKey: "vault" });
  await Direct.create({
    workspaceId: w,
    pair: "test",
    kind: "group",
    name: "Vault chat",
    state: "accepted",
    people: [{ userId: a, generation: 1 }],
  });
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("deduplicates concurrent favorites, refreshes visits and applies personal limits", async () => {
  const target = { kind: "project", id: project.id };
  await Promise.all([write("star", target), write("star", target)]);
  expect((await read("starred")).items).toHaveLength(1);
  expect((await read("starred", b)).items).toEqual([]);
  await write("star", target, false);
  expect((await read("starred")).items).toEqual([]);
  await write("visit", target);
  const first = (await read("recents")).items[0].at;
  await write("visit", { kind: "task", id: task.id });
  await write("visit", target);
  const rows = (await read("recents")).items;
  expect(rows).toHaveLength(2);
  expect(rows[0].at.getTime()).toBeGreaterThan(first.getTime());
  await personalize(w, a, { action: "limit", limit: 1 });
  expect((await read("recents")).items.map((r) => r.kind)).toEqual(["project"]);
});
it("searches only authorized objects and treats query syntax literally", async () => {
  expect((await find("vault")).items.map((i) => i.kind)).toEqual([
    "project",
    "task",
    "folder",
    "sheet",
    "resource",
    "conversation",
  ]);
  expect(await find("vault", b)).toEqual({ items: [], more: false });
  expect((await find("Alice", b)).items).toEqual([]);
  expect((await find("Bob")).items[0].kind).toBe("member");
  expect((await find(".*")).items).toEqual([]);
  await expect(
    personalize(w, b, { action: "visit", target: { kind: "sheet", id: sheet.id } }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await Task.insertMany(
    Array.from({ length: 11 }, (_, i) => ({
      workspaceId: w,
      projectId: project.id,
      key: "X-" + i,
      title: "Page test",
    })),
  );
  expect((await find("Page test")).more).toBe(true);
  expect((await find("Page test", a, 1)).items).toHaveLength(1);
});
it("hides removed links and archived sheets from favorites, history and search", async () => {
  const resource = { kind: "resource", id: sheet.id, link };
  await write("star", resource);
  await write("visit", { kind: "sheet", id: sheet.id });
  expect((await read("starred")).items[0].link).toBe(link);
  await SheetRow.updateOne({ sheetId: sheet.id }, { $set: { values: [""] } });
  expect((await read("starred")).items).toEqual([]);
  await Sheet.updateOne({ _id: sheet.id }, { $set: { archived: true } });
  expect((await read("recents")).items).toEqual([]);
  expect((await find("registry")).items).toEqual([]);
});
it("orders activity, restricts project visibility and protects work summaries", async () => {
  const scope = { workspaceId: w, projectId: project.id };
  await ProjectActivity.create({ ...scope, actorId: a, event: "created" });
  const row = await WorkSession.create({
    ...scope,
    userId: a,
    state: "Completed",
    summary: "Private notes",
  });
  await WorkEvent.create({
    workspaceId: w,
    sessionId: row.id,
    actorId: a,
    action: "checkout",
    at: new Date(Date.now() + 500),
    requestId: "done",
  });
  const feed = async (user) => (await read("activity", user, { projectId: project.id })).items;
  expect(await feed(b)).toEqual([]);
  expect((await feed(a)).map((i) => i.action)).toEqual(["checkout", "created"]);
  expect((await feed(a))[0].summary).toBe("Private notes");
  await Project.updateOne({ _id: project.id }, { $set: { visibility: "workspace" } });
  expect((await feed(b))[0].summary).toBeUndefined();
  await Project.updateOne({ _id: project.id }, { $set: { archivedAt: new Date() } });
  expect(await feed(a)).toEqual([]);
  expect((await find("Vault task")).items).toEqual([]);
});
