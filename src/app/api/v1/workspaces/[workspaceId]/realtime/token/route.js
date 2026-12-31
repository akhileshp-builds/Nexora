import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { limit } from "@/features/identity/server/services/account.service";
import { tokenParams } from "@/features/realtime/server/access.service";
import { ably } from "@/features/realtime/server/ably";
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  if (!(await limit("realtime:" + user.id, 60, 1))) throw new ApiError("RATE_LIMITED");
  const params = await tokenParams(workspaceId, user.id);
  try {
    const token = await ably().auth.requestToken(params);
    return { token, channels: Object.keys(params.capability) };
  } catch {
    throw new ApiError("UNAVAILABLE");
  }
});
