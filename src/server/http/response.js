import "server-only";
import { monitor } from "@/server/logging/monitor";
import { after } from "next/server";
import { ApiError } from "./errors";
import { logRequest } from "@/server/logging/logger";

export function withApi(handler, { status = 200 } = {}) {
  return async function route(request, context) {
    const requestId = crypto.randomUUID();
    const start = performance.now();
    const headers = { "Cache-Control": "no-store", "X-Request-Id": requestId };
    const meta = { requestId };
    let response;
    try {
      const data = await handler(request, context);
      if (
        process.env.ABLY_API_KEY &&
        request?.url &&
        request.method === "POST" &&
        /^\/api\/v1\/workspaces\/[^/]+(?:\/(?:tasks|projects|time|chat|notifications))?$/.test(
          new URL(request.url).pathname,
        )
      ) {
        after(async () => {
          try {
            const { flush } = await import("@/features/realtime/server/worker");
            await flush({ limit: 10, budget: 4000 });
          } catch {
            console.warn(JSON.stringify({ event: "realtime.drainDeferred" }));
          }
        });
      }
      if (data instanceof Response) {
        data.headers.set("X-Request-Id", requestId);
        response = data;
      } else
        response =
          status === 204
            ? new Response(null, { status, headers })
            : Response.json({ data, meta }, { status, headers });
    } catch (cause) {
      const { code, message, fields, status } =
        cause instanceof ApiError ? cause : new ApiError("INTERNAL");
      response = Response.json({ error: { code, message, fields }, meta }, { status, headers });
    }
    if (response.status >= 500) await monitor("api.failure");
    logRequest(requestId, response.status, Math.round(performance.now() - start));
    return response;
  };
}
