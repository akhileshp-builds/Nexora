import { it, expect, beforeAll, afterAll } from "vitest";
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
