import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import { fileURLToPath } from "node:url";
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
  [
    fileURLToPath(import.meta.resolve("next/dist/bin/next")),
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "3291",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      MONGODB_URI: uri,
      APP_ORIGIN: origin,
      NEXTAUTH_URL: origin,
      NEXTAUTH_SECRET: randomBytes(32).toString("hex"),
      ABLY_API_KEY: "",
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
  const context = await browser.newContext();
  const page = await context.newPage();
  for (let retry = 0; retry < 40; retry++) {
    if (await fetch(origin + "/api/v1/health").catch(() => null)) break;
    await wait(250);
  }
  if (process.env.NEXORA_PUBLIC_CHECKS === "1") {
    process.env.PORT = new URL(origin).port;
    await import("./smoke.mjs");
    await import("./public-browser.mjs");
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
  await page.getByText("Active Projects", { exact: true }).waitFor();
  await page.getByRole("button", { name: "Create Project" }).click();
  await page.getByLabel("Project name").fill("Launch test");
  await page.getByRole("button", { name: "Create", exact: true }).click();
  await page.getByRole("cell", { name: "Launch test" }).waitFor({ timeout: 10000 });
  for (const width of [1440, 768, 320]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["Light", "Dark"]) {
      await page.getByRole("button", { name: "Change theme" }).click();
      await page.getByRole("menuitemradio", { name: theme }).click();
      await page.locator("html[data-theme=" + theme.toLowerCase() + "]").waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    if (width < 1280)
      await page.getByRole("button", { name: "Notifications", exact: true }).click();
    await page.getByRole("tab", { name: "Messages" }).click();
    await page
      .getByRole("tabpanel", { name: "Messages" })
      .getByRole("link", { name: /Launch test/ })
      .waitFor({ timeout: 15000 });
    if (width < 1280) await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Dashboard" }).waitFor();
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByRole("button", { name: "Toggle navigation" }).click();
  await page.getByRole("button", { name: "Toggle inbox" }).click();
  await page.reload();
  await page.locator('button[aria-label="Toggle navigation"][aria-expanded="false"]').waitFor();
  await page.locator('button[aria-label="Toggle inbox"][aria-expanded="false"]').waitFor();
  await page.keyboard.press("Control+k");
  await page.getByRole("textbox", { name: "Search" }).fill("Launch test");
  await page.getByRole("link", { name: "Launch test · project", exact: true }).click();
  await page.getByRole("heading", { name: "Launch test", exact: true }).waitFor();
  await page.getByRole("button", { name: "Star project", exact: true }).click();
  await page
    .getByRole("button", { name: "Unstar project", exact: true })
    .waitFor({ timeout: 10000 });
  await page.getByRole("link", { name: "Starred", exact: true }).click();
  await page.getByRole("link", { name: "Launch test", exact: true }).click();
  const resources = page.getByRole("button", { name: "Resources", exact: true });
  await resources.click();
  await page.getByLabel("Sheet name").fill("Prototype lab");
  await page.getByRole("button", { name: "Create sheet" }).click();
  await page.getByRole("button", { name: "Add row" }).click({ timeout: 10000 });
  await page.getByLabel("Prototype Name row 1").fill("Explorer");
  await page.getByLabel("Demo URL row 1").fill("https://example.test/");
  await page.getByText(/Saved · v[2-9]/).waitFor({ timeout: 10000 });
  await page.reload();
  await resources.click();
  await page.getByRole("button", { name: "Prototype lab" }).click();
  assert.equal(await page.getByLabel("Prototype Name row 1").inputValue(), "Explorer");
  const download = page.waitForEvent("download", { timeout: 12000 });
  await page.getByRole("button", { name: "Export XLSX" }).click();
  const file = await download;
  await page.locator('input[type="file"]').setInputFiles({
    name: "resources.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: await import("node:fs/promises").then(async (fs) => fs.readFile(await file.path())),
  });
  assert.equal(
    await page.getByLabel("Prototype Name row 2").inputValue({ timeout: 10000 }),
    "Explorer",
  );
  await page.getByText(/Saved · v[3-9]/).waitFor({ timeout: 10000 });
  await page.getByRole("link", { name: "Recents", exact: true }).click();
  await page.getByRole("link", { name: "Prototype lab", exact: true }).click();
  await page.getByLabel("Prototype Name row 2").waitFor({ timeout: 10000 });
  const board = page.getByRole("button", { name: "Task Board" });
  await board.click();
  await page.getByRole("button", { name: "New task" }).click();
  await page.getByLabel("Task title").fill("Persist movement");
  const today = await page.evaluate(() => new Date().toLocaleDateString("sv-SE"));
  await page.getByLabel("Due date", { exact: true }).fill(today);
  await page.getByRole("button", { name: "Create task" }).click();
  const handle = page.getByRole("button", { name: /^Drag / });
  await handle.waitFor();
  const todo = page.getByRole("region", { name: "To Do" });
  const saved = page.waitForResponse(
    (r) => r.url().endsWith("/tasks") && r.request().method() === "POST",
    { timeout: 10000 },
  );
  await handle.dragTo(todo, { steps: 20 });
  assert.equal((await saved).status(), 200);
  await page.reload();
  await board.click();
  await todo.getByText("Persist movement").waitFor({ timeout: 10000 });
  await page.route(
    "**/tasks",
    (route) => route.fulfill({ status: 403, json: { error: { message: "Test move rejected" } } }),
    { times: 1 },
  );
  await handle.dragTo(page.getByRole("region", { name: "Backlog" }), { steps: 20 });
  await page.getByText("Test move rejected").waitFor({ timeout: 10000 });
  await todo.getByText("Persist movement").waitFor({ timeout: 10000 });
  // The dnd-kit pointer sensor captures clicks for 50 ms after pointerup,
  // including the click synthesized by Enter. Wait on the same browser clock.
  await page.waitForTimeout(60);
  const restoredTask = todo.getByRole("button", { name: "Persist movement", exact: true });
  await restoredTask.focus();
  assert.ok(await restoredTask.evaluate((el) => el === document.activeElement));
  await restoredTask.press("Enter");
  const back = page.getByRole("button", { name: "Move to Backlog" });
  await back.waitFor();
  const moved = page.waitForResponse(
    (r) => r.url().endsWith("/tasks") && r.request().method() === "POST",
    { timeout: 10000 },
  );
  await back.press("Enter");
  assert.equal((await moved).status(), 200);
  await page.reload();
  await board.click();
  await page
    .getByRole("region", { name: "Backlog" })
    .getByText("Persist movement")
    .waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: "Timeline", exact: true }).click();
  await page.getByRole("heading", { name: "Project schedule" }).waitFor();
  await page.getByRole("button", { name: "Sprints", exact: true }).click();
  await page.getByLabel("Sprint name").fill("Launch sprint");
  await page.getByLabel("Sprint goal").fill("Test planning");
  await page.getByLabel("Sprint start").fill(today);
  await page.getByLabel("Sprint end").fill(today);
  await page.getByRole("button", { name: "Create sprint" }).click();
  await page
    .getByLabel(/^Assign .* to sprint$/)
    .selectOption({ label: "Launch sprint" }, { timeout: 10000 });
  await page.getByRole("button", { name: "Return to backlog" }).waitFor({ timeout: 10000 });
  await page.getByRole("button", { name: "Start sprint" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Complete sprint" }).click({ timeout: 10000 });
  await page.getByText("Launch sprint · Velocity 0").waitFor({ timeout: 10000 });
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  for (const mode of ["Daily", "Weekly", "Monthly"]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    await page.getByRole("link", { name: /Persist movement/ }).waitFor({ timeout: 10000 });
  }
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("link", { name: "Time Tracking", exact: true })
    .click();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const work = page.getByLabel("Work project");
  await work.selectOption({ label: "Launch test" }, { timeout: 10000 });
  await page.getByLabel("Work task").selectOption({ index: 1 });
  const peer = await page.context().newPage();
  await peer.goto(page.url());
  await peer.getByLabel("Work project").selectOption({ label: "Launch test" });
  await peer.getByLabel("Work task").selectOption({ index: 1 });
  // Release both tabs' check-ins together before either tab can refresh.
  const arrivals = [];
  const barrier = (route) => {
    arrivals.push(route);
    if (arrivals.length === 2) for (const request of arrivals) void request.continue();
  };
  const tabs = [page, peer];
  await Promise.all(tabs.map((tab) => tab.route("**/time", barrier, { times: 1 })));
  const replies = tabs.map((tab) =>
    tab.waitForResponse((r) => r.url().endsWith("/time") && r.request().method() === "POST", {
      timeout: 10000,
    }),
  );
  await Promise.all(
    tabs.map((tab) => tab.getByRole("button", { name: "Check in", exact: true }).click()),
  );
  assert.deepEqual((await Promise.all(replies)).map((r) => r.status()).sort(), [200, 409]);
  await peer.getByRole("button", { name: "Pause", exact: true }).waitFor({ timeout: 10000 });
  await button("Pause").waitFor({ timeout: 10000 });
  await page.reload();
  await button("Pause").click();
  await button("Resume").waitFor({ timeout: 10000 });
  await peer.getByRole("button", { name: "Resume", exact: true }).waitFor({ timeout: 10000 });
  await peer.close();
  await page.reload();
  await button("Resume").waitFor({ timeout: 10000 });
  await button("Sign Out").click();
  await page.getByText(/Signing out does not complete/).waitFor();
  await button("Cancel").click();
  await button("Checkout").click();
  await button("Cancel").click();
  await button("Resume").click();
  await button("Pause").click();
  await button("Resume").waitFor({ timeout: 10000 });
  await button("Checkout").click();
  await page.getByLabel("Work summary").fill("   ");
  await button("Submit checkout").click();
  await page.getByText("Describe the work before checking out.").waitFor({ timeout: 5000 });
  await page.getByLabel("Work summary").fill("Validated release workflow");
  await button("Submit checkout").click();
  await button("Check in").waitFor({ timeout: 10000 });
  await page.locator("summary").filter({ hasText: "Completed" }).click();
  await page.getByText("Validated release workflow").waitFor();
  await work.selectOption({ label: "Launch test" });
  await page.getByLabel("Work task").selectOption({ index: 1 });
  await button("Check in").click();
  await button("Checkout").click();
  await page.getByLabel("Work summary").fill("Second pass on the same task");
  await button("Submit checkout").click();
  await button("Check in").waitFor({ timeout: 10000 });
  assert.equal(await page.locator("summary").filter({ hasText: "Completed" }).count(), 2);
  await page.getByLabel("Timesheet period").selectOption("Weekly");
  await page.getByLabel("Timesheet period").selectOption("Monthly");
  await page.getByRole("link", { name: "Reports", exact: true }).click();
  await page
    .getByRole("table", { name: "Project detail" })
    .getByText("Launch test")
    .waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Weekly", exact: true }).click();
  await page.getByLabel("Report category").selectOption({ label: "Time tracking" });
  await page.getByRole("table", { name: "Time by employee" }).waitFor({ timeout: 10000 });
  await page.locator(".recharts-surface").first().waitFor({ timeout: 10000 });
  for (const ext of ["CSV", "XLSX"]) {
    const ready = page.waitForEvent("download", { timeout: 15000 });
    await button("Export " + ext).click();
    assert.ok((await ready).suggestedFilename().endsWith("." + ext.toLowerCase()));
  }
  await page.getByRole("button", { name: "Refresh reports" }).click();
  await page.getByRole("table", { name: "Time by employee" }).waitFor({ timeout: 10000 });
  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ colorScheme: width === 820 ? "dark" : "light" });
    await page.getByRole("table", { name: "Time by employee" }).waitFor();
    assert.ok(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      "Reports must fit the viewport at " + width,
    );
  }
  for (const label of [
    "Employee performance",
    "Project performance",
    "Workload distribution",
    "Task completion",
    "Deadlines and overdue",
    "Review and quality",
  ]) {
    await page.getByLabel("Report category").selectOption({ label });
    await page.getByRole("heading", { name: label, exact: true }).waitFor({ timeout: 5000 });
  }
  const recipient = await browser.newContext();
  const second = await recipient.newPage();
  const peerEmail = "peer@example.test";
  const ownerFixture = await mongoose.connection.collection("users").findOne({ emailKey: email });
  await mongoose.connection.collection("users").insertOne({
    emailKey: peerEmail,
    role: "member",
    workspaceId: ownerFixture.workspaceId,
    status: "active",
    verifiedAt: new Date(),
    displayName: "Chat Peer",
    passwordHash: await argon2.hash(password),
    sessions: [],
  });
  await second.goto(origin + "/login");
  await second.getByLabel("Email", { exact: true }).fill(peerEmail);
  await second.getByLabel("Password", { exact: true }).fill(password);
  await second.getByRole("button", { name: "Log in" }).click();
  await second.getByRole("link", { name: /My workspace/ }).click();
  for (const tab of [page, second]) {
    await tab.getByRole("link", { name: "Messages", exact: true }).click();
    await tab.getByRole("button", { name: /^Contacts/ }).click();
  }
  await page.getByLabel("Contact email").fill(peerEmail);
  await button("Send request").click();
  await second.getByRole("button", { name: "accept", exact: false }).click({ timeout: 15000 });
  await second.getByLabel("Message", { exact: true }).waitFor({ timeout: 10000 });
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", { name: /Chat Peer/ })
    .first()
    .click({ timeout: 15000 });
  await recipient.setOffline(true);
  await page.getByLabel("Message", { exact: true }).fill("Offline recovery test");
  await button("Send message").click();
  await page.getByText("Sent", { exact: true }).waitFor({ timeout: 10000 });
  await recipient.setOffline(false);
  await second.bringToFront();
  await second.getByRole("log").getByText("Offline recovery test").waitFor({ timeout: 15000 });
  await page.getByText("Read", { exact: true }).waitFor({ timeout: 15000 });
  await second.getByLabel("Message", { exact: true }).fill("Received from peer");
  await second.getByRole("button", { name: "Send message" }).click();
  await page.getByRole("log").getByText("Received from peer").waitFor({ timeout: 15000 });
  await page.bringToFront();
  await button("New group").click();
  const groupDialog = page.getByRole("dialog");
  await groupDialog.getByLabel("Group name").fill("Launch circle");
  await groupDialog.getByLabel("Chat Peer").check();
  await groupDialog.getByRole("button", { name: "Create group" }).click();
  await page.getByRole("heading", { name: "Launch circle" }).waitFor({ timeout: 15000 });
  await page.getByLabel("Message", { exact: true }).fill("Studio launch");
  await button("Send message").click();
  await second.bringToFront();
  await second.getByRole("button", { name: /Launch circle/ }).click({ timeout: 15000 });
  await second.getByRole("log").getByText("Studio launch").waitFor({ timeout: 15000 });
  await page.bringToFront();
  await button("Pin message").click();
  await page.getByText(/Pinned messages/).waitFor();
  await page.getByRole("button", { name: /Launch test.*project/i }).click();
  await page.getByRole("heading", { name: "Launch test", exact: true }).waitFor();
  await page.getByLabel("Message", { exact: true }).fill("Project handoff");
  await button("Send message").click();
  await page.getByRole("log").getByText("Project handoff").waitFor();
  await page.getByRole("link", { name: "Notifications", exact: true }).click();
  await second.getByRole("link", { name: "Notifications", exact: true }).click();
  await second.getByText("Company news", { exact: true }).waitFor();
  await recipient.setOffline(true);
  await page.getByText("Compose announcement").click();
  await page.getByLabel("Title", { exact: true }).fill("Release news");
  await page.getByLabel("Message", { exact: true }).fill("Launch is ready");
  await page.getByRole("button", { name: "Publish or schedule" }).click();
  await page.getByText("Launch is ready", { exact: true }).waitFor({ timeout: 15000 });
  await recipient.setOffline(false);
  await second.bringToFront();
  await second.getByText("Launch is ready", { exact: true }).waitFor({ timeout: 15000 });
  await second.getByRole("button", { name: "Acknowledge" }).click();
  await second.getByRole("button", { name: "Acknowledge" }).waitFor({ state: "hidden" });
  await recipient.close();
  await page.bringToFront();
  await page.getByRole("link", { name: "Admin", exact: true }).click();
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
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  const settingsUrl = origin + "/api/v1/settings";
  const account = await page.request.get(settingsUrl);
  assert.equal(account.status(), 200);
  assert.equal(account.headers()["cache-control"], "no-store");
  const accountData = (await account.json()).data;
  assert.equal(accountData.email, email);
  assert.ok(accountData.sessions.some((s) => s.current));
  assert.deepEqual(Object.keys(accountData.sessions[0]).sort(), [
    "current",
    "expiresAt",
    "id",
    "lastSeenAt",
    "remember",
  ]);
  const literalName = "Test <b>QA</b>";
  await page.getByLabel("Profile name", { exact: true }).fill(literalName);
  await page.getByLabel("Designation").fill("Architect");
  await page.locator('select[name="theme"]').selectOption("dark");
  await page.getByLabel("Share read receipts").uncheck();
  await button("Save profile").click();
  await page.getByText("Saved", { exact: true }).waitFor();
  await page.getByText("Notification preferences", { exact: true }).click();
  await page.getByLabel("Disable contact").check();
  const savedPreference = page.waitForResponse(
    (r) => r.url().endsWith("/notifications") && r.request().method() === "POST",
  );
  await button("Save preferences").click();
  assert.equal((await savedPreference).status(), 200);
  await page.reload();
  await page.getByLabel("Designation").waitFor();
  const profileButton = page.getByRole("button", { name: "User profile" });
  assert.ok((await profileButton.textContent()).includes(literalName));
  assert.equal(await profileButton.locator("b").count(), 0);
  assert.equal(
    await page.getByLabel("Profile name", { exact: true }).getAttribute("maxlength"),
    "120",
  );
  assert.equal(await page.getByLabel("Designation").inputValue(), "Architect");
  assert.equal(await page.getByLabel("Share read receipts").isChecked(), false);
  await page.locator("html[data-theme=dark]").waitFor();
  await page.getByText("Notification preferences", { exact: true }).click();
  await page.locator('input[value="contact"]:checked').waitFor();
  await page.getByLabel("New invitation validity").fill("4");
  const updatePolicy = page.waitForResponse(
    (r) => r.url().endsWith("/settings") && r.request().method() === "POST",
  );
  await button("Save workspace settings").click();
  assert.equal((await updatePolicy).status(), 200);
  await page.reload();
  await page.getByLabel("New invitation validity").waitFor();
  assert.equal(await page.getByLabel("New invitation validity").inputValue(), "4");
  await page
    .getByRole("navigation", { name: "Workspace navigation" })
    .getByRole("link", { name: "Time Tracking", exact: true })
    .click();
  await work.selectOption({ label: "Launch test" });
  await button("Check in").click();
  await button("Pause").waitFor();
  await page.getByRole("link", { name: "Workspaces", exact: true }).click();
  const cookies = await page.context().cookies();
  assert.ok(cookies.some((c) => c.name.endsWith("session-token") && c.httpOnly));
  await page.getByText("Sign out from all devices").click();
  await page.getByLabel("Work summary").fill("Finished verification");
  await button("Check out and continue signing out").click();
  await page.waitForURL(origin + "/login");
  assert.equal(
    await mongoose.connection
      .collection("worksessions")
      .countDocuments({ summary: "Finished verification", open: false, state: "Completed" }),
    1,
  );
  await page.context().addCookies(cookies);
  assert.equal((await page.request.get(settingsUrl)).status(), 401);
  await page.goto(origin + "/workspace");
  await page.waitForURL(origin + "/login");
  console.log("Auth.js login, access guards, CSRF and revoked cookie checks passed.");
} finally {
  await browser?.close();
  app.kill();
  await mongoose.disconnect();
  await db.stop();
}
