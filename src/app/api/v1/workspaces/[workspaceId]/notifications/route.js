import { workspaceScope as scope } from "@/server/http/workspace";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { readJson } from "@/server/http/validation";

import { command } from "@/features/notifications/schemas/notification.schema";
import {
  listNotifications,
  writeNotification,
  scheduledNotifications,
} from "@/features/notifications/server/notification.service";

export const GET = withApi(async (request, context) =>
  listNotifications(
    ...(await scope(context)),
    new URL(request.url).searchParams.get("preview") === "1",
  ),
);
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  const args = await scope(context);
  const c = await readJson(request, command);
  const result = await writeNotification(...args, c);
  if (c.action === "announce") await scheduledNotifications(args[0]);
  return result;
});
