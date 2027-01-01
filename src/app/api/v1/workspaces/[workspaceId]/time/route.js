import { workspaceScope as scope } from "@/server/http/workspace";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { readJson } from "@/server/http/validation";

import { period, timeCommand } from "@/features/time/schemas/time.schema";
import { changeTime, timesheet } from "@/features/time/server/time.service";

export const GET = withApi(async (request, context) => {
  const args = await scope(context);
  const query = period.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) throw new ApiError("INVALID_REQUEST");
  return timesheet(...args, query.data);
});
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  return changeTime(...(await scope(context)), await readJson(request, timeCommand));
});
