import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { readJson } from "@/server/http/validation";
import { sessionUser } from "@/server/auth/options";
import { commands, id } from "@/features/workspaces/schemas/workspace.schema";
import {
  createSpace,
  execute,
  dashboard,
} from "@/features/workspaces/server/services/workspace.service";
import { limit } from "@/features/identity/server/services/account.service";
async function identity() {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  return user.id;
}
export const GET = withApi(async (_, context) => {
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  return dashboard(workspaceId, await identity());
});
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  const userId = await identity();
  const { workspaceId } = await context.params;
  const command = await readJson(request, commands);
  if (!(await limit("workspace:" + userId, 60, 1))) throw new ApiError("RATE_LIMITED");
  if (command.action === "create" && workspaceId === "new")
    return { id: await createSpace(userId, command.name) };
  if (!id.safeParse(workspaceId).success || command.action === "create")
    throw new ApiError("INVALID_REQUEST");
  return execute(workspaceId, userId, command);
});
