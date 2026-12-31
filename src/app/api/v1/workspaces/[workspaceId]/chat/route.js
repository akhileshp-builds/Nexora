import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { readJson, validate } from "@/server/http/validation";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { limit } from "@/features/identity/server/services/account.service";
import { chatWrite, contacts, history } from "@/features/chat/server/chat.service";
import { chatCommand, historyQuery } from "@/features/chat/schemas/chat.schema";
async function scope(context) {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  return [workspaceId, user.id];
}
export const GET = withApi(async (request, context) => {
  const args = await scope(context);
  const params = new URL(request.url).searchParams;
  return params.size
    ? history(...args, validate(historyQuery, Object.fromEntries(params)))
    : contacts(...args);
});
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  const args = await scope(context);
  const c = await readJson(request, chatCommand);
  const requestContact = c.action === "request";
  if (
    !(await limit(
      "chat:" + args[1] + ":" + c.action,
      requestContact ? 20 : 180,
      requestContact ? 60 : 1,
    ))
  )
    throw new ApiError("RATE_LIMITED");
  return chatWrite(...args, c);
});
