import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { chromium } from "@playwright/test";
import mongoose from "mongoose";
import argon2 from "argon2";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
const db = await MongoMemoryReplSet.create({
  replSet: { count: 1 },
  binary: { version: "7.0.14" },
});
const origin = "http://127.0.0.1:3291";
const uri = db.getUri("nexora_test");
const app = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3291"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      MONGODB_URI: uri,
      APP_ORIGIN: origin,
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      RESEND_API_KEY: "",
      MAIL_FROM: "",
    },
  },
);
let browser;
try {
  await mongoose.connect(uri);
  const password = randomBytes(24).toString("hex");
  const email = "test@example.test";
  await mongoose.connection.collection("users").insertOne({
    emailKey: email,
    role: "owner",
    workspaceId: new mongoose.Types.ObjectId(),
    status: "active",
    verifiedAt: new Date(),
    displayName: "Test",
    passwordHash: await argon2.hash(password),
    sessions: [],
  });
  browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "msedge" });
  const page = await browser.newPage();
  for (let retry = 0; retry < 40; retry++) {
    if (await fetch(origin + "/api/v1/health").catch(() => null)) break;
    await wait(250);
  }
  await page.goto(origin + "/workspace");
  await page.waitForURL(origin + "/login");
  const action = origin + "/api/v1/auth/logout-all";
  const post = { headers: { origin, "x-nexora": "1" }, data: {} };
  assert.equal((await page.request.post(action, post)).status(), 401);
  assert.equal((await page.request.post(action, { data: {} })).status(), 403);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await page.getByText("Welcome, Test").waitFor({ timeout: 10000 });
  await page.getByRole("link", { name: /My workspace/ }).click();
  await page.getByRole("heading", { name: "Team directory" }).waitFor();
  await page.getByRole("button", { name: "Invite member" }).click();
  await page.getByLabel("Employee email").fill("invitee@example.test");
  await page.getByRole("combobox").selectOption("manager");
  await page.getByLabel("Manage invitations").uncheck();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Rename" }).click();
  await page.getByLabel("Workspace name").fill("Example team");
  await page.getByRole("button", { name: "Save name" }).click();
  await page.getByRole("heading", { name: "Example team" }).waitFor({ timeout: 10000 });
  await page.getByRole("link", { name: "Workspaces" }).click();
  const cookies = await page.context().cookies();
  assert.ok(cookies.some((c) => c.name.endsWith("session-token") && c.httpOnly));
  await page.getByText("Sign out from all devices").click();
  await page.waitForURL(origin + "/login");
  await page.context().addCookies(cookies);
  await page.goto(origin + "/workspace");
  await page.waitForURL(origin + "/login");
  console.log("Auth.js login, access guards, CSRF and revoked cookie checks passed.");
} finally {
  await browser?.close();
  app.kill();
  await mongoose.disconnect();
  await db.stop();
}
