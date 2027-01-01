import assert from "node:assert/strict";
import { chromium } from "@playwright/test";
import { personas, emailFor, passwords, workspaceName } from "../scripts/uat.js";
import { pathToFileURL } from "node:url";

export async function smoke(origin, env, local = false) {
  const url = new URL(origin);
  if (
    local
      ? origin !== "http://127.0.0.1:3294"
      : env.NEXORA_ENV !== "staging" ||
        url.protocol !== "https:" ||
        url.origin !== origin ||
        origin !== env.UAT_ORIGIN
  )
    throw Error("Invalid smoke target");
  const credentials = passwords(env);
  const browser = await chromium.launch({ channel: env.BROWSER_CHANNEL || "msedge" });
  const headers = env.VERCEL_AUTOMATION_BYPASS_SECRET
    ? { "x-vercel-protection-bypass": env.VERCEL_AUTOMATION_BYPASS_SECRET }
    : {};
  try {
    for (const role of personas) {
      const context = await browser.newContext();
      try {
        const page = await context.newPage();
        if (Object.keys(headers).length)
          await page.route(origin + "/**", async (route) => {
            // Keep automation credentials on the original request only.
            const response = await route.fetch({
              headers: { ...(await route.request().allHeaders()), ...headers },
              maxRedirects: 0,
            });
            const location = response.headers().location;
            if (location && new URL(location, origin).origin !== origin) return route.abort();
            await route.fulfill({ response });
          });
        async function get(path) {
          const response = await page.request.get(origin + path, { headers, maxRedirects: 0 });
          assert.equal(response.status(), 200);
          return (await response.json()).data;
        }
        assert.equal((await get("/api/v1/health")).status, "ok");
        await page.goto(origin + "/login");
        if (new URL(page.url()).origin !== origin) throw Error("Origin changed");
        await page.getByLabel("Email", { exact: true }).fill(emailFor(role));
        await page.getByLabel("Password", { exact: true }).fill(credentials[role]);
        await page.getByRole("button", { name: "Log in" }).click();
        await page.getByRole("link", { name: workspaceName }).click();
        await page.getByText("Active Projects", { exact: true }).waitFor();
        const id = new URL(page.url()).pathname.split("/").at(-1);
        assert.match(id, /^[a-f0-9]{24}$/);
        const root = "/api/v1/workspaces/" + id;
        const data = await get(root);
        assert.equal(data.actor.role, role);
        const project = data.projects.find((p) => p.key === "uat20");
        assert.ok(project);
        const settings = await get("/api/v1/settings?workspaceId=" + id);
        assert.equal(Boolean(settings.workspace), role === "admin");
        assert.equal(settings.email, emailFor(role));
        if (role === "member") {
          const day = await get(
            root + "/time?start=2025-01-15T00:00:00.000Z&end=2025-01-16T00:00:00.000Z",
          );
          const fixture = day.rows.find((r) => r.summary === "Synthetic acceptance fixture");
          assert.equal(fixture.state, "Completed");
          assert.equal(
            fixture.intervals.reduce((sum, i) => sum + Date.parse(i.end) - Date.parse(i.start), 0),
            5400000,
          );
        }
        if (role === "admin" || role === "member") {
          const { summary } = await get(
            root + "/reports?from=2025-01-15&to=2025-01-15&zone=UTC&project=" + project._id,
          );
          assert.equal(summary.active, 1.5);
          assert.equal(summary.paused, 0.5);
        }
        await page
          .getByRole("navigation", { name: "Workspace navigation" })
          .getByRole("button", { name: "Sign Out", exact: true })
          .click();
        await page.waitForURL(origin + "/login");
        console.log(role + " workspace smoke passed");
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await smoke(process.env.APP_ORIGIN, process.env);
  } catch {
    console.error(
      "Staging smoke failed. Check target, fixture, browser, access and report totals.",
    );
    process.exitCode = 1;
  }
}
