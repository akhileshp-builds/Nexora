import { expect, it, vi, afterEach } from "vitest";
import { checkRelease } from "@/server/env/release";
import { monitor } from "@/server/logging/monitor";
import { GET } from "@/app/api/internal/readiness/route";
import { connectDatabase } from "@/server/db/connection";
import { requireMigration } from "@/server/db/release";
vi.mock("@/server/db/connection", () => ({ connectDatabase: vi.fn() }));
vi.mock("@/server/db/release", () => ({ requireMigration: vi.fn() }));
const origin = "https://uat.example.test";
const env = {
  NEXORA_ENV: "staging",
  APP_ORIGIN: origin,
  NEXTAUTH_URL: origin,
  MONGODB_URI: "mongodb+srv://tester:fake@cluster.mongodb.net/nexora_staging",
  NEXTAUTH_SECRET: "a".repeat(40),
  CRON_SECRET: "b".repeat(40),
  ABLY_API_KEY: "fake:test",
  RESEND_API_KEY: "re_fake",
  MAIL_FROM: "uat@example.test",
  R2_ACCOUNT_ID: "a".repeat(32),
  R2_BUCKET: "uat",
  R2_ACCESS_KEY_ID: "test",
  R2_SECRET_ACCESS_KEY: "test",
  SENTRY_DSN: "https://fake@o123.ingest.us.sentry.io/456",
};
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("enforces hosted environment separation and complete provider configuration", () => {
  expect(() => checkRelease(env)).not.toThrow();
  for (const patch of [
    { NEXORA_ENV: "production" },
    { MONGODB_URI: env.MONGODB_URI + "?tls=false" },
    { NEXTAUTH_URL: "http://localhost" },
    { CRON_SECRET: env.NEXTAUTH_SECRET },
    { R2_BUCKET: "" },
    { VAPID_PRIVATE_KEY: "partial" },
    { SENTRY_DSN: origin },
  ])
    expect(() => checkRelease({ ...env, ...patch })).toThrow();
});
it("protects readiness before database access and hides dependency failures", async () => {
  for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true })),
  );
  const probe = (token) =>
    GET(
      new Request(origin + "/api/internal/readiness", {
        headers: { authorization: "Bearer " + token },
      }),
    );
  expect((await probe("wrong")).status).toBe(403);
  expect(connectDatabase).not.toHaveBeenCalled();
  requireMigration.mockRejectedValueOnce(new Error(env.MONGODB_URI));
  const failed = await probe(env.CRON_SECRET);
  expect(failed.status).toBe(503);
  expect(await failed.text()).not.toContain(env.MONGODB_URI);
  const ready = await probe(env.CRON_SECRET);
  expect(ready.status).toBe(200);
  expect(ready.headers.get("cache-control")).toBe("no-store");
  expect((await ready.json()).data).toEqual({ status: "ready" });
});
it("only reports allowed categories and never includes application credentials", async () => {
  vi.stubEnv("SENTRY_DSN", env.SENTRY_DSN);
  vi.stubEnv("NEXORA_ENV", "staging");
  vi.stubEnv("NEXTAUTH_SECRET", env.NEXTAUTH_SECRET);
  const send = vi.fn(async () => ({ ok: true }));
  vi.stubGlobal("fetch", send);
  await monitor(env.NEXTAUTH_SECRET);
  await monitor("api.failure");
  expect(send).toHaveBeenCalledTimes(1);
  const [target, { body }] = send.mock.calls[0];
  expect(target).toBe("https://o123.ingest.us.sentry.io/api/456/envelope/");
  expect(body).not.toContain(env.NEXTAUTH_SECRET);
  expect(JSON.parse(body.split("\n")[2]).message).toBe("api.failure");
});
