import { it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { User } from "@/features/identity/server/models/user.model";
import {
  Workspace,
  Membership,
  prepare,
} from "@/features/workspaces/server/models/workspace.model";
import { roles } from "@/features/workspaces/permissions";
import { Project } from "@/features/projects/server/project.model";
import { Notification } from "@/features/notifications/server/notification.model";
import { listNotifications } from "@/features/notifications/server/notification.service";
import { dashboard } from "@/features/workspaces/server/services/workspace.service";
let db, w, user, project;
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ binary: { version: "7.0.14" }, replSet: { count: 1 } });
  await mongoose.connect(db.getUri("nexora_test"));
  await prepare();
  user = (
    await User.create({
      displayName: "A",
      emailKey: "a@example.test",
      verifiedAt: new Date(),
      status: "active",
    })
  ).id;
  w = (await Workspace.create({ name: "Test" })).id;
  await Membership.create({
    workspaceId: w,
    userId: user,
    permissions: roles.owner,
    role: "owner",
  });
  const fields = {
    workspaceId: w,
    leadId: user,
    generation: 1,
    name: "One",
    key: "one",
    description: "A".repeat(2000),
  };
  project = await Project.create(fields);
  const privateProject = await Project.create({
    ...fields,
    leadId: new mongoose.Types.ObjectId(),
    key: "hidden",
  });
  await Notification.insertMany(
    Array.from({ length: 41 }, (_, i) => ({
      workspaceId: w,
      userId: user,
      generation: 1,
      eventKey: "test" + i,
      type: "project",
      title: "Event",
      projectId: i === 40 ? privateProject._id : project._id,
    })),
  );
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
async function measure(run) {
  const calls = [];
  mongoose.set("debug", (collection, method) => calls.push(collection + "." + method));
  try {
    const data = await run();
    return { data, calls, bytes: Buffer.byteLength(JSON.stringify(data)) };
  } finally {
    mongoose.set("debug", false);
  }
}
it("loads workspace views without unrelated roster, audit and task queries", async () => {
  const { data, calls, bytes } = await measure(() => dashboard(w, user, "settings"));
  expect(data.projects).toHaveLength(1);
  expect(data.projects[0].name).toBe("One");
  expect(calls).not.toContain("tasks.aggregate");
  expect(calls).not.toContain("users.find");
  expect(data.team).toEqual([]);
  expect(data.logs).toEqual([]);
  expect(bytes).toBeLessThan(2000);
  expect((await dashboard(w, user, "admin")).team).toHaveLength(1);
  expect((await dashboard(w, user, "dashboard")).projects[0].counts.total).toBe(0);
});
it("bounds repeated project access reads and rechecks permissions on the next inbox request", async () => {
  const { data, calls } = await measure(() => listNotifications(w, user));
  expect(data.items).toHaveLength(40);
  const preview = await listNotifications(w, user, true);
  expect(preview.items).toHaveLength(20);
  expect(preview.unread).toBe(40);
  expect(preview.members).toBeUndefined();
  expect(preview.news).toBeUndefined();
  expect(calls.length).toBeLessThan(15);
  await Project.updateOne(
    { _id: project._id },
    { $set: { leadId: new mongoose.Types.ObjectId() } },
  );
  expect((await listNotifications(w, user)).items).toEqual([]);
  expect((await listNotifications(w, user, true)).unread).toBe(0);
});
it("retains older unread and mention previews beyond the first cursor batch", async () => {
  const now = Date.now();
  await Notification.insertMany(
    Array.from({ length: 245 }, (_, i) => ({
      workspaceId: w,
      userId: user,
      generation: 1,
      eventKey: "batch" + i,
      title: "Item " + i,
      type: i < 25 ? "mention" : "time",
      readAt: i < 25 ? null : new Date(now),
      createdAt: new Date(now + i * 1000),
    })),
  );
  const preview = await listNotifications(w, user, true);
  expect(preview.unread).toBe(25);
  expect(preview.items).toHaveLength(40);
  expect(preview.items.filter((n) => n.type === "mention")).toHaveLength(20);
  expect(preview.items.at(-1).title).toBe("Item 5");
  expect((await listNotifications(w, user)).items).toHaveLength(245);
});
