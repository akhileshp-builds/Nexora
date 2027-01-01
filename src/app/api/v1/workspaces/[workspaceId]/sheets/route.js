import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
import { validate, readJson } from "@/server/http/validation";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { query, command } from "@/features/resources/schemas/sheet.schema";
import { readSheets, changeSheet } from "@/features/resources/server/sheet.service";
async function scope(context) {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  return [validate(id, (await context.params).workspaceId), user.id];
}
export const GET = withApi(async (req, ctx) =>
  readSheets(
    ...(await scope(ctx)),
    validate(query, Object.fromEntries(new URL(req.url).searchParams)),
  ),
);
export const POST = withApi(async (req, ctx) => {
  if (req.headers.get("origin") !== process.env.APP_ORIGIN || req.headers.get("x-nexora") !== "1")
    throw new ApiError("FORBIDDEN");
  return changeSheet(...(await scope(ctx)), await readJson(req, command));
});
