import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { validate } from "@/server/http/validation";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { reportQuery } from "@/features/reports/schemas/report.schema";
import { report } from "@/features/reports/server/report.service";
import { limit } from "@/features/identity/server/services/account.service";
export const GET = withApi(async (req, context) => {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const workspaceId = validate(id, (await context.params).workspaceId);
  const query = validate(reportQuery, Object.fromEntries(new URL(req.url).searchParams));
  if (!(await limit("reports:" + user.id, 40, 1))) throw new ApiError("RATE_LIMITED");
  return report(workspaceId, user.id, query);
});
