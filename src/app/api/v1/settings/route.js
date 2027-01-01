import { getToken } from "next-auth/jwt";
import { ready } from "@/server/auth/options";
import { current } from "@/features/identity/server/services/account.service";
import { withApi } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { ApiError } from "@/server/http/errors";
import { command } from "@/features/settings/schemas/settings.schema";
import { settings } from "@/features/settings/server/settings.repository";
import { change } from "@/features/settings/server/settings.service";
import { id } from "@/features/workspaces/schemas/workspace.schema";
async function authenticate(request) {
  await ready();
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  if (!(await current(token))) throw new ApiError("UNAUTHENTICATED");
  return token;
}
export const GET = withApi(async (request) => {
  const workspaceId = new URL(request.url).searchParams.get("workspaceId");
  if (workspaceId !== null && !id.safeParse(workspaceId).success)
    throw new ApiError("INVALID_REQUEST");
  return settings(await authenticate(request), workspaceId);
});
export const POST = withApi(async (request) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  await change(await authenticate(request), await readJson(request, command));
  return { saved: true };
});
