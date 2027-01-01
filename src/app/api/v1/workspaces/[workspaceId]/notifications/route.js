import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { readJson } from "@/server/http/validation";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { command } from "@/features/notifications/schemas/notification.schema";
import {
  listNotifications,
  writeNotification,
  scheduledNotifications,
} from "@/features/notifications/server/notification.service";
async function scope(context) {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  return [workspaceId, user.id];
}
export const GET = withApi(async (_, context) => listNotifications(...(await scope(context))));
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
