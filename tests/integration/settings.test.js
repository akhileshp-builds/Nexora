import { it, beforeAll, afterAll, expect, vi } from "vitest";
import sharp from "sharp";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { command } from "@/features/settings/schemas/settings.schema";
import { settings, hash } from "@/features/settings/server/settings.repository";
import { change } from "@/features/settings/server/settings.service";
import { protect, login, current } from "@/features/identity/server/services/account.service";
import { User } from "@/features/identity/server/models/user.model";
import {
  Workspace,
  Membership,
  AuditLog,
} from "@/features/workspaces/server/models/workspace.model";
import { sendLink } from "@/server/integrations/mail";
import { bounds } from "@/features/time/duration";
import { notify } from "@/features/notifications/server/notify";
import { Notification } from "@/features/notifications/server/notification.model";
vi.mock("@/server/integrations/mail", () => ({ sendLink: vi.fn() }));
let db, workspaceId, passwordHash;
const password = "secure synthetic password";
beforeAll(async () => {
  db = await MongoMemoryReplSet.create({ binary: { version: "7.0.14" }, replSet: { count: 1 } });
  await mongoose.connect(db.getUri());
  passwordHash = await protect(password);
  workspaceId = (await Workspace.create({ name: "Example" })).id;
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
async function fixture(role = "member") {
  const emailKey = crypto.randomUUID() + "@example.test";
  const u = await User.create({
    emailKey,
    displayName: "User",
    verifiedAt: new Date(),
    status: "active",
    passwordHash,
    sessions: ["first", "second"].map((s) => ({
      hash: hash(s + emailKey),
      lastSeenAt: new Date(),
      expiresAt: new Date(Date.now() + 600000),
    })),
  });
  await Membership.create({
    workspaceId,
    userId: u.id,
    role,
    permissions: role === "owner" ? ["rename", "edit", "invite"] : [],
  });
  return [
    { sub: u.id, sid: "first" + emailKey },
    { sub: u.id, sid: "second" + emailKey },
  ];
}
const submit = (token, data) => change(token, command.parse(data));
it("shares profile changes across sessions, rejects stale writes and invalid images", async () => {
  const [a, b] = await fixture();
  const update = {
    action: "profile",
    version: 0,
    image: "",
    department: "Design",
    designation: "Designer",
    displayName: "Lee",
    preferences: {
      theme: "dark",
      navigation: "compact",
      inbox: "closed",
      timezone: "Asia/Kolkata",
      dateFormat: "dd/MM/yyyy",
      timeFormat: "24",
      presence: false,
      lastSeen: false,
      typing: false,
      receipts: false,
    },
  };
  await expect(
    submit(a, { ...update, image: "data:image/jpeg;base64,YQ==" }),
  ).rejects.toMatchObject({ code: "VALIDATION_FAILED" });
  const photo = await sharp({ create: { width: 80, height: 60, channels: 3, background: "white" } })
    .jpeg()
    .toBuffer();
  await submit(a, { ...update, image: "data:image/jpeg;base64," + photo.toString("base64") });
  await expect(submit(b, { ...update, displayName: "stale" })).rejects.toMatchObject({
    code: "CONFLICT",
  });
  const result = await settings(b, workspaceId);
  expect(
    await sharp(Buffer.from(result.profile.image.split(",")[1], "base64")).metadata(),
  ).toMatchObject({ width: 160, height: 160, format: "webp" });
  expect(result.profile).toMatchObject({
    displayName: "Lee",
    preferences: update.preferences,
    version: 1,
  });
  expect(JSON.stringify(result)).not.toContain(hash(a.sid));
  expect(bounds("2026-03-08", "Daily", "America/New_York")).toEqual({
    start: "2026-03-08T05:00:00.000Z",
    end: "2026-03-09T04:00:00.000Z",
  });
});
it("restricts workspace policy, audits updates and enforces notification rules", async () => {
  const [owner] = await fixture("owner"),
    [member] = await fixture();
  const update = {
    ...(await settings(owner, workspaceId)).workspace,
    action: "workspace",
    workspaceId,
  };
  update.policy.disabled = ["task"];
  expect((await settings(member, workspaceId)).workspace).toBeUndefined();
  await expect(settings(member, String(new mongoose.Types.ObjectId()))).rejects.toMatchObject({
    code: "NOT_FOUND",
  });
  await expect(submit(member, update)).rejects.toMatchObject({ code: "FORBIDDEN" });
  await submit(owner, update);
  await expect(submit(owner, update)).rejects.toMatchObject({ code: "CONFLICT" });
  expect(await AuditLog.countDocuments({ workspaceId, event: "settings" })).toBe(1);
  await mongoose.connection.transaction((session) =>
    notify(session, workspaceId, [member.sub], { type: "task", title: "Hidden", eventKey: "t1" }),
  );
  expect(await Notification.countDocuments()).toBe(0);
});
it("revokes a selected session and then the current one", async () => {
  const [a, b] = await fixture();
  const { sessions } = await settings(a);
  await submit(a, { action: "revoke", sessionId: sessions.find((s) => !s.current).id });
  expect(await current(b)).toBeNull();
  expect(await current(a)).toBeTruthy();
  await submit(a, { action: "logout", all: false });
  expect(await current(a)).toBeNull();
});
it("requires reauthentication and session-bound email verification before revoking devices", async () => {
  const [a, b] = await fixture();
  const email = "changed@example.test";
  await expect(
    submit(a, { action: "email", currentPassword: "wrong", email }),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await submit(a, { action: "email", currentPassword: password, email });
  const code = sendLink.mock.calls.at(-1)[2];
  await expect(submit(b, { action: "confirm", code })).rejects.toMatchObject({
    code: "INVALID_LINK",
  });
  expect((await settings(a)).email).not.toBe(email);
  await submit(a, { action: "confirm", code });
  expect(await current(b)).toBeNull();
  expect(await current(a)).toBeNull();
  expect(await login({ email, password })).toBeTruthy();
});
it("replaces password and invalidates both sessions", async () => {
  const [a, b] = await fixture();
  const { email } = await settings(a);
  await submit(a, { action: "password", currentPassword: password, password: password + " new" });
  expect(await login({ email, password })).toBeNull();
  expect(await login({ email, password: password + " new" })).toBeTruthy();
  expect(await current(a)).toBeNull();
  expect(await current(b)).toBeNull();
});
