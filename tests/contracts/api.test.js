import { it, expect, vi } from "vitest";
import { z } from "zod";
import { GET } from "@/app/api/v1/health/route";
import { withApi } from "@/server/http/response";
import { readJson } from "@/server/http/validation";

it("returns only liveness and a correlated request ID", async () => {
  const log = vi.spyOn(console, "info").mockImplementation(() => {});
  const response = await GET();
  const requestId = response.headers.get("x-request-id");
  expect(requestId).toBeTruthy();
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toEqual({ data: { status: "ok" }, meta: { requestId } });
  expect(JSON.parse(log.mock.calls[0][0])).toMatchObject({ requestId, status: 200 });
});
it("does not log or return unexpected errors", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const response = await withApi(() => {
    throw new Error("private");
  })();
  expect(response.status).toBe(500);
  expect(await response.text()).not.toContain("private");
  expect(log.mock.calls.flat().join()).not.toContain("private");
});
const route = withApi((request) =>
  readJson(request, z.strictObject({ name: z.string().trim().min(1) })),
);
it.each([
  ["{", 400],
  ['{"name":" "}', 422],
  ['{"name":"A","admin":true}', 422],
  ["a".repeat(262145), 413],
  ['{"name":"A"}', 200],
])("handles JSON case %#", async (body, status) => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  const response = await route(
    new Request("http://localhost", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
    }),
  );
  expect(response.status).toBe(status);
});
