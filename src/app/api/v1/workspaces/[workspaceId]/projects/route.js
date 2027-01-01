import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { readJson } from "@/server/http/validation";
import { projectCommands } from "@/features/projects/schemas/project.schema";
import {
  executeProject,
  projectDetail,
  workspaceFolders,
} from "@/features/projects/server/project.service";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { dashboard } from "@/features/workspaces/server/services/workspace.service";
async function scope(context) {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  return { workspaceId, userId: user.id };
}
export const GET = withApi(async (request, context) => {
  const { workspaceId, userId } = await scope(context);
  const projectId = new URL(request.url).searchParams.get("projectId");
  if (projectId) {
    if (!id.safeParse(projectId).success) throw new ApiError("NOT_FOUND");
    return projectDetail(workspaceId, userId, projectId);
  }
  const data = await dashboard(workspaceId, userId, "projects");
  return { projects: data.projects, folders: await workspaceFolders(workspaceId, userId) };
});
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  const { workspaceId, userId } = await scope(context);
  return executeProject(workspaceId, userId, await readJson(request, projectCommands));
});
