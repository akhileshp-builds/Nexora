import {
  listNotifications,
  writeNotification,
  scheduledNotifications,
} from "@/features/notifications/server/notification.service";
import { notify } from "@/features/notifications/server/notify";
import { sendNotification } from "web-push";
import { push } from "@/features/notifications/server/push";
import { command } from "@/features/notifications/schemas/notification.schema";
import { Notification } from "@/features/notifications/server/notification.model";
import { vi, it, expect, beforeAll, afterAll } from "vitest";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import {
  Workspace,
  Membership,
  prepare,
} from "@/features/workspaces/server/models/workspace.model";
import { User } from "@/features/identity/server/models/user.model";
import { chatWrite, contacts, history } from "@/features/chat/server/chat.service";
import { Direct, Message } from "@/features/chat/server/chat.model";
import { tokenParams } from "@/features/realtime/server/access.service";
import { chatCommand } from "@/features/chat/schemas/chat.schema";
import { Outbox } from "@/features/realtime/server/outbox.model";
import { executeProject } from "@/features/projects/server/project.service";
import { Task } from "@/features/tasks/server/task.model";
import { ChatFile } from "@/features/chat/server/chat.model";
import { upload, download } from "@/features/chat/server/file.service";
import { inspect, limitBytes } from "@/features/chat/server/storage";
let db, w, a, b, admin, foreign;
const post = (user, c) => chatWrite(w, user, chatCommand.parse(c));
const list = (user) => contacts(w, user);
const request = (email = "bob@example.test") => post(a, { action: "request", email });
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri());
  await prepare();
  w = (await Workspace.create({ name: "One" })).id;
  foreign = (await Workspace.create({ name: "Two" })).id;
  async function add(name, workspaceId = w) {
    const user = await User.create({
      displayName: name,
      emailKey: name + "@example.test",
      status: "active",
      verifiedAt: new Date(),
    });
    await Membership.create({
      workspaceId,
      userId: user.id,
      role: name === "admin" ? "admin" : "member",
    });
    return user.id;
  }
  a = await add("alice");
  b = await add("bob");
  admin = await add("admin");
  await add("other", foreign);
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("suppresses discovery, gates contact transitions and isolates one persistent conversation", async () => {
  for (const email of ["alice@example.test", "unknown@example.test", "other@example.test"])
    expect(await request(email)).toEqual({ accepted: true });
  expect(await list(a)).toEqual([]);
  await Promise.all([request(" BOB@example.test "), request()]);
  const pending = (await list(b))[0];
  expect(pending.state).toBe("incoming");
  expect(JSON.stringify(pending)).not.toContain("@");
  expect(await Direct.countDocuments()).toBe(1);
  const conversationId = String(pending.id);
  const act = (user, action, version) => post(user, { action, version, conversationId });
  await expect(act(a, "accept", 1)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(history(w, a, { conversationId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await act(a, "cancel", 1);
  await request();
  await act(b, "reject", 3);
  await request();
  await act(b, "accept", 5);
  const channels = async (user) => Object.keys((await tokenParams(w, user)).capability);
  expect((await channels(a)).some((k) => k.endsWith(conversationId))).toBe(true);
  expect((await channels(admin)).some((k) => k.endsWith(conversationId))).toBe(false);
  const send = {
    action: "send",
    conversationId,
    clientId: crypto.randomUUID(),
    body: "Hello [one]",
  };
  const duplicate = await Promise.all([post(a, send), post(a, send)]);
  expect(duplicate[0].seq).toBe(duplicate[1].seq);
  expect(await Message.countDocuments()).toBe(1);
  expect(await Outbox.countDocuments({ "event.type": "message.created" })).toBe(1);
  await expect(post(a, { ...send, body: "changed" })).rejects.toMatchObject({ code: "CONFLICT" });
  const receipt = { action: "receipt", conversationId, seq: 1, read: false };
  await expect(post(admin, receipt)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(history(w, admin, { conversationId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(history(foreign, a, { conversationId })).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(post(a, receipt)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(post(b, { ...receipt, seq: 2 })).rejects.toMatchObject({ code: "INVALID_REQUEST" });
  const read = () => history(w, a, { conversationId });
  expect((await read()).peer.read).toBe(0);
  expect((await list(b))[0].unread).toBe(1);
  await post(b, receipt);
  expect((await read()).peer).toMatchObject({ delivered: 1, read: 0 });
  await post(b, { ...receipt, read: true });
  expect((await list(b))[0].unread).toBe(0);
  expect((await read()).peer.read).toBe(1);
  await User.updateOne(
    { _id: b },
    { $set: { preferences: { receipts: false, presence: false, lastSeen: false } } },
  );
  expect((await read()).peer).toMatchObject({ read: 0, delivered: 1 });
  expect((await list(b))[0].unread).toBe(0);
  expect((await list(a))[0]).toMatchObject({ status: "offline", lastSeen: null });
  expect(
    Object.keys((await tokenParams(w, b)).capability).some((k) => k.includes(":presence:")),
  ).toBe(false);
  await User.updateOne({ _id: b }, { $unset: { preferences: 1 } });
  await post(b, { action: "react", conversationId, seq: 1, emoji: "👍" });
  expect((await read()).items[0].reactions).toHaveLength(1);
  const edit = { action: "edit", conversationId, seq: 1, version: 1, body: "Revised [one]" };
  await expect(post(b, edit)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await post(a, edit);
  expect((await history(w, b, { conversationId, search: "[one]" })).items).toHaveLength(1);
  await post(b, { ...send, body: "Reply", replyTo: 1, clientId: crypto.randomUUID() });
  expect((await read()).items[1].reply).toBe(edit.body);
  await post(a, { action: "delete", seq: 1, version: 2, conversationId });
  expect((await read()).items[1].reply).toBe("");
  await post(a, { action: "preference", key: "pinned", value: true, conversationId });
  expect((await list(a))[0].pinned).toBe(true);
  expect((await list(b))[0].pinned).toBeFalsy();
  for (let i = 0; i < 30; i++)
    await post(b, { ...send, body: "Offline " + i, clientId: crypto.randomUUID() });
  const first = await read();
  expect(first.items).toHaveLength(30);
  expect(
    (await history(w, a, { conversationId, before: first.before })).items.map((m) => m.seq),
  ).toEqual([1, 2]);
  await act(a, "remove", 6);
  await expect(read()).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await channels(b)).some((k) => k.endsWith(conversationId))).toBe(false);
  await request();
  await act(b, "accept", 8);
  expect(await Direct.countDocuments()).toBe(1);
  expect((await read()).items).toEqual([]);
}, 30000);

it("targets announcements and deduplicates notifications", async () => {
  const cmd = {
    action: "announce",
    title: "Release",
    message: "Launch",
    priority: "Normal",
    audience: [b],
    attachments: [],
    pinned: true,
    publishAt: new Date(Date.now() - 1000).toISOString(),
    expiresAt: null,
  };
  await expect(writeNotification(w, a, cmd)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await writeNotification(w, admin, cmd);
  await scheduledNotifications(w);
  await scheduledNotifications(w);
  const data = await listNotifications(w, b);
  expect(data.items.filter((n) => n.type === "news")).toHaveLength(1);
  expect((await listNotifications(w, a)).news).toHaveLength(0);
  const n = data.items.find((n) => n.type === "news");
  await writeNotification(w, b, { action: "read", id: String(n._id) });
  expect(
    (await listNotifications(w, b)).items.find((x) => String(x._id) === String(n._id)).readAt,
  ).toBeTruthy();
  await expect(
    writeNotification(w, a, { action: "acknowledge", id: String(n._id) }),
  ).rejects.toMatchObject({ code: "NOT_FOUND" });
  await writeNotification(w, b, { action: "all" });
  expect((await listNotifications(w, admin)).news[0].acknowledgements).toBe(0);
  await writeNotification(w, b, { action: "acknowledge", id: String(n._id) });
  expect((await listNotifications(w, admin)).news[0].acknowledgements).toBe(1);
  const event = { eventKey: "stable-test", title: "Test", type: "member" };
  await mongoose.connection.transaction(async (session) => {
    await notify(session, w, [b], event);
    await notify(session, w, [b], event);
  });
  expect(
    (await listNotifications(w, b)).items.filter((n) => n.eventKey === "stable-test"),
  ).toHaveLength(1);
});
vi.mock("web-push", () => ({ sendNotification: vi.fn() }));
it("limits push to opted-in users and rejects arbitrary endpoints", async () => {
  const prefs = {
    action: "preferences",
    sound: false,
    browser: true,
    disabled: [],
    subscription: {
      endpoint: "https://fcm.googleapis.com/test",
      keys: { auth: "a".repeat(22), p256dh: "b".repeat(87) },
    },
  };
  expect(
    command.safeParse({
      ...prefs,
      subscription: { ...prefs.subscription, endpoint: "https://example.test/" },
    }).success,
  ).toBe(false);
  await writeNotification(w, b, command.parse(prefs));
  vi.stubEnv("VAPID_PRIVATE_KEY", "test");
  try {
    await mongoose.connection.transaction((s) =>
      notify(s, w, [b], { eventKey: "push-test", type: "member", title: "Private" }),
    );
    const row = await Notification.findOne({ workspaceId: w, userId: b, eventKey: "push-test" });
    const event = {
      type: "notification.created",
      scope: { workspaceId: w, id: b },
      eventId: row.deliveryId,
    };
    await push({ ...event, scope: { workspaceId: w, id: a } });
    expect(sendNotification).not.toHaveBeenCalled();
    await push(event);
    expect(sendNotification).toHaveBeenCalledTimes(1);
    expect(sendNotification.mock.calls[0][1]).not.toContain("Private");
    expect((await listNotifications(w, b)).preferences.subscription).toBeUndefined();
    await writeNotification(w, b, { ...prefs, browser: false });
    await push(event);
    expect(sendNotification).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
  }
});
async function connectContact(id, email) {
  await request(email);
  const incoming = (await list(id)).find((r) => r.state === "incoming");
  if (incoming)
    await post(id, {
      conversationId: String(incoming.id),
      action: "accept",
      version: incoming.version,
    });
}
it("manages rooms, join boundaries, moderation, receipts, transfers and private attachments", async () => {
  await connectContact(b, "bob@example.test");
  const create = { action: "group", members: [b], name: "Studio", description: "Project launch" };
  await expect(post(a, { ...create, members: [admin] })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  const { id: conversationId } = await post(a, create);
  const run = (user, action, fields = {}) => post(user, { action, conversationId, ...fields });
  const send = (body, extras = {}) =>
    run(a, "send", { body, clientId: crypto.randomUUID(), ...extras });
  const read = (user) => history(w, user, { conversationId });
  await expect(read(admin)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(run(a, "leave", { version: 1 })).rejects.toMatchObject({ code: "FORBIDDEN" });
  await expect(run(b, "kick", { userId: a, version: 1 })).rejects.toMatchObject({
    code: "FORBIDDEN",
  });
  const raw = Buffer.from("Project notes");
  const fake = async () => raw;
  const details = { conversationId, name: "../team notes.txt", purpose: "attachment" };
  const file = await upload(
    w,
    a,
    details,
    new Response(raw, { headers: { "Content-Type": "text/plain" } }),
    async () => {},
  );
  expect(file.name).toBe("team_notes.txt");
  expect(() => inspect(raw, "notes.png", "image/png", "attachment")).toThrow();
  expect(() =>
    inspect(Buffer.alloc(limitBytes + 1), "big.txt", "text/plain", "attachment"),
  ).toThrow();
  await expect(upload(w, admin, details, new Response(raw), async () => {})).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  const first = await send("Agenda", { mentions: [b], attachment: file.id });
  await expect(download(w, b, file.id, fake)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await ChatFile.updateOne({ _id: file.id }, { $set: { status: "clean" } });
  expect(await (await download(w, b, file.id, fake)).text()).toBe("Project notes");
  await expect(download(w, b, file.id, async () => Buffer.from("changed"))).rejects.toMatchObject({
    code: "UNAVAILABLE",
  });
  await expect(download(w, admin, file.id, fake)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await run(b, "receipt", { seq: first.seq, read: true });
  expect((await read(a)).receipts[0].read).toBe(first.seq);
  await run(a, "pin", { seq: first.seq, version: 1, value: true });
  expect((await read(b)).pinned).toHaveLength(1);
  await connectContact(admin, "admin@example.test");
  const race = await Promise.allSettled(
    [1, 2].map(() => run(a, "add", { version: 1, userId: admin })),
  );
  expect(race.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  expect(race.find((r) => r.status === "rejected").reason.code).toBe("CONFLICT");
  expect((await read(admin)).items).toHaveLength(0);
  expect((await read(admin)).pinned).toHaveLength(0);
  await expect(download(w, admin, file.id, fake)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await send("After join", { replyTo: first.seq });
  expect((await read(admin)).items[0].reply).toBeUndefined();
  await run(a, "promote", { userId: admin, version: 2 });
  await run(admin, "kick", { userId: b, version: 3 });
  await expect(read(b)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await expect(download(w, b, file.id, fake)).rejects.toMatchObject({ code: "NOT_FOUND" });
  await run(a, "transfer", { userId: admin, version: 4 });
  await run(a, "leave", { version: 5 });
  await expect(read(a)).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect((await list(admin)).find((r) => String(r.id) === conversationId).role).toBe("owner");
}, 30000);

it("synchronizes explicit project access and converts a message exactly once", async () => {
  const { id: projectId } = await executeProject(w, admin, {
    action: "create",
    name: "Ops",
    key: "OPS",
    visibility: "workspace",
  });
  const { id: conversationId } = await post(admin, { action: "project", projectId });
  const read = () => history(w, a, { conversationId });
  await expect(read()).rejects.toMatchObject({ code: "NOT_FOUND" });
  const change = (role) =>
    executeProject(w, admin, { action: "member", projectId, userId: a, role });
  const send = () =>
    post(admin, {
      conversationId,
      action: "send",
      body: "Draft roadmap",
      clientId: crypto.randomUUID(),
    });
  await send();
  await change("contributor");
  expect((await read()).items).toHaveLength(0);
  const message = await send();
  expect((await read()).items).toHaveLength(1);
  const convert = {
    action: "convert",
    conversationId,
    projectId,
    seq: message.seq,
    version: 1,
    title: "Plan",
  };
  const results = await Promise.allSettled([post(a, convert), post(a, convert)]);
  expect(results.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  expect(
    await Task.countDocuments({ workspaceId: w, projectId, description: "Draft roadmap" }),
  ).toBe(1);
  await change("viewer");
  await expect(
    post(a, { action: "send", body: "blocked", clientId: crypto.randomUUID(), conversationId }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await change("remove");
  await expect(read()).rejects.toMatchObject({ code: "NOT_FOUND" });
  expect(
    Object.keys((await tokenParams(w, a)).capability).some((k) => k.endsWith(conversationId)),
  ).toBe(false);
}, 30000);
