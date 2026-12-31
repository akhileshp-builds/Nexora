import assert from "node:assert/strict";
const port = Number(process.env.PORT || 3000);
const origin = "http://127.0.0.1:" + port;
const home = await fetch(origin);
assert.equal(home.status, 200);
assert.ok((await home.text()).includes("Application is running"));
const response = await fetch(origin + "/api/v1/health");
assert.equal(response.status, 200);
assert.ok(response.headers.get("x-request-id"));
assert.deepEqual(await response.json(), {
  data: { status: "ok" },
  meta: { requestId: response.headers.get("x-request-id") },
});
const missing = await fetch(origin + "/missing-smoke-page");
assert.equal(missing.status, 404);
assert.ok((await missing.text()).includes("Page not found"));
console.log("Home, liveness and not-found checks passed.");
