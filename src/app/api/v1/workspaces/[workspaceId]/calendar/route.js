import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { validate } from "@/server/http/validation";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { calendarQuery } from "@/features/planning/schemas/planning.schema";
import { calendar } from "@/features/planning/server/calendar.service";
export const GET = withApi(async (req, context) => {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  return calendar(
    validate(id, (await context.params).workspaceId),
    user.id,
    validate(calendarQuery, Object.fromEntries(new URL(req.url).searchParams)),
  );
});
