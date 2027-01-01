import "server-only";
import { hosted, SENTRY_DSN_PATTERN } from "../env/release.js";

// No exception, request, path, cookie, user, body or provider response enters the envelope.
export async function monitor(kind) {
  if (!["api.failure", "render.failure", "outbox.failure", "configuration.failure"].includes(kind))
    return;
  if (!hosted() || !process.env.SENTRY_DSN) return;
  try {
    const dsn = process.env.SENTRY_DSN;
    if (!SENTRY_DSN_PATTERN.test(dsn)) throw Error();
    const url = new URL(dsn);
    const event_id = crypto.randomUUID().replaceAll("-", "");
    const body =
      [
        { event_id, dsn },
        { type: "event" },
        {
          event_id,
          message: kind,
          level: "error",
          platform: "node",
          environment: process.env.NEXORA_ENV,
          timestamp: Date.now() / 1000,
        },
      ]
        .map((value) => JSON.stringify(value))
        .join("\n") + "\n";
    const response = await fetch(url.origin + "/api" + url.pathname + "/envelope/", {
      method: "POST",
      headers: { "content-type": "application/x-sentry-envelope" },
      body,
      redirect: "error",
      signal: AbortSignal.timeout(2000),
      cache: "no-store",
    });
    if (!response.ok) throw Error();
  } catch {
    console.warn(JSON.stringify({ event: "monitor.unavailable" }));
  }
}
