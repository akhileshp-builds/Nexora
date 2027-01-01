import "server-only";
import { sessionUser } from "@/server/auth/options";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { ApiError } from "./errors";
// Identity and path validation only. Services check membership and resource access.
export async function workspaceScope(context) {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  return [workspaceId, user.id];
}
