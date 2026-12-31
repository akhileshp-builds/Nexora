import { it, expect, vi, beforeAll, afterAll } from "vitest";
import { MongoMemoryServer } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import {
  invite,
  signup,
  redeem,
  requestLink,
  login,
  current,
  revoke,
  changeStatus,
  limit,
} from "@/features/identity/server/services/account.service";
import { User } from "@/features/identity/server/models/user.model";
import { sendLink } from "@/server/integrations/mail";
vi.mock("@/server/integrations/mail", () => ({ sendLink: vi.fn() }));
let db;
const email = "member@example.test";
const password = "a synthetic test password";
const latest = () => sendLink.mock.calls.at(-1)[2];
const identity = async () => {
  const user = await login({ email, password });
  return { sub: user.id, sid: user.sid };
};
let owner;
beforeAll(async () => {
  db = await MongoMemoryServer.create({ binary: { version: "7.0.14" } });
  await mongoose.connect(db.getUri(), { autoIndex: false });
  await invite("owner@example.test");
  owner = await User.findOne({ role: "owner" });
}, 180000);
afterAll(async () => {
  await mongoose.disconnect();
  await db?.stop();
});
it("requires a valid invitation, unique signup and verification", async () => {
  expect(await invite("other@example.test")).toBe(false);
  await invite(" MEMBER@example.test ", owner);
  const data = { email, password, displayName: "Member", token: latest() };
  expect(await signup({ ...data, token: "invalid" })).toBe(false);
  expect(await signup(data)).toBe(true);
  expect(await signup(data)).toBe(false);
  expect(await login({ email, password })).toBeNull();
  const token = latest();
  await User.updateOne({ emailKey: email }, { expiresAt: new Date(0) });
  expect(await redeem({ token }, "verify")).toBe(false);
  await requestLink(email, "verify");
  const outcomes = await Promise.all([1, 2].map(() => redeem({ token: latest() }, "verify")));
  expect(outcomes.sort()).toEqual([false, true]);
  expect(await User.countDocuments({ emailKey: email })).toBe(1);
});
it("rejects invalid credentials and revokes individual and all sessions", async () => {
  expect(await login({ email, password: "wrong" })).toBeNull();
  const first = await identity(),
    second = await identity();
  expect((await current(first)).role).toBe("member");
  await revoke(first);
  expect(await current(first)).toBeNull();
  expect(await current(second)).toBeTruthy();
  await revoke(second, true);
  expect(await current(second)).toBeNull();
  expect(await current(null)).toBeNull();
});
it("blocks disabled accounts and prevents stale session revival", async () => {
  const token = await identity();
  await changeStatus(owner, email, false);
  expect(await current(token)).toBeNull();
  await changeStatus(owner, email, true);
  expect(await current(token)).toBeNull();
});
it("consumes recovery once and invalidates old credentials and sessions", async () => {
  await mongoose.connection.collection("authlimits").deleteMany({});
  const session = await identity();
  await requestLink(email, "reset");
  const data = { token: latest(), password: "another synthetic password" };
  expect(await redeem(data, "reset")).toBe(true);
  expect(await redeem(data, "reset")).toBe(false);
  expect(await current(session)).toBeNull();
  expect(await login({ email, password })).toBeNull();
  expect(await login({ email, password: data.password })).toBeTruthy();
  expect(await limit("sample", 1)).toBe(true);
  expect(await limit("sample", 1)).toBe(false);
});
