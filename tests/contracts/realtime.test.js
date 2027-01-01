import { it, expect, vi } from "vitest";
import { POST } from "@/app/api/v1/workspaces/[workspaceId]/realtime/token/route";
import { GET } from "@/app/api/internal/outbox/route";
import { ApiError } from "@/server/http/errors";
const mocks = vi.hoisted(() => ({
  session: vi.fn(),
  params: vi.fn(),
  issue: vi.fn(),
  flush: vi.fn(),
}));
vi.mock("@/server/auth/options", () => ({ sessionUser: mocks.session }));
vi.mock("@/features/identity/server/services/account.service", () => ({ limit: async () => true }));
vi.mock("@/features/realtime/server/access.service", () => ({ tokenParams: mocks.params }));
vi.mock("@/features/realtime/server/ably", () => ({
  ably: () => ({ auth: { requestToken: mocks.issue } }),
}));
vi.mock("@/features/notifications/server/notification.service", () => ({
  scheduledNotifications: async () => {},
}));
vi.mock("@/server/db/connection", () => ({ connectDatabase: async () => {} }));
vi.mock("@/features/realtime/server/worker", () => ({ flush: mocks.flush }));
it("rejects anonymous, foreign origin and removed members before requesting Ably tokens", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  const origin = "https://nexora.test",
    workspaceId = "a".repeat(24),
    id = "b".repeat(24);
  vi.stubEnv("APP_ORIGIN", origin);
  const post = (from = origin) =>
    POST(
      new Request(origin + "/api/v1/workspaces/" + workspaceId + "/realtime/token", {
        method: "POST",
        headers: { origin: from, "x-nexora": "1" },
        body: JSON.stringify({ clientId: "admin", capability: { "*": ["publish"] } }),
      }),
      { params: { workspaceId } },
    );
  expect((await post()).status).toBe(401);
  mocks.session.mockResolvedValue({ id });
  expect((await post("https://other.test")).status).toBe(403);
  mocks.params.mockRejectedValueOnce(new ApiError("NOT_FOUND"));
  expect((await post()).status).toBe(404);
  expect(mocks.issue).not.toHaveBeenCalled();
  const params = { clientId: id, ttl: 120000, capability: { private: ["subscribe"] } };
  mocks.params.mockResolvedValue(params);
  mocks.issue.mockResolvedValue({ token: "short-lived" });
  const res = await post();
  expect(mocks.params).toHaveBeenCalledWith(workspaceId, id);
  expect(mocks.issue).toHaveBeenCalledWith(params);
  expect(res.headers.get("cache-control")).toBe("no-store");
  expect((await res.json()).data).toEqual({
    token: { token: "short-lived" },
    channels: ["private"],
  });
});
it("requires scheduler authentication before attempting a drain", async () => {
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
  vi.stubEnv("CRON_SECRET", "test-scheduler");
  const run = (authorization) =>
    GET(new Request("https://nexora.test/api/internal/outbox", { headers: { authorization } }));
  expect((await run("Bearer wrong")).status).toBe(403);
  expect(mocks.flush).not.toHaveBeenCalled();
  mocks.flush.mockResolvedValue({ delivered: 1, failed: 0 });
  expect((await run("Bearer test-scheduler")).status).toBe(200);
  expect(mocks.flush).toHaveBeenCalledOnce();
});
