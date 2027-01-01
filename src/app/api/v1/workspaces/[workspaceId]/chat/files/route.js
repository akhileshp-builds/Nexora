import { z } from "zod";
import { sessionUser } from "@/server/auth/options";
import { withApi } from "@/server/http/response";
import { validate } from "@/server/http/validation";
import { ApiError } from "@/server/http/errors";
import { limit } from "@/features/identity/server/services/account.service";
import { id } from "@/features/workspaces/schemas/workspace.schema";
import { upload, download } from "@/features/chat/server/file.service";
async function scope(context) {
  const user = await sessionUser();
  if (!user) throw new ApiError("UNAUTHENTICATED");
  const { workspaceId } = await context.params;
  if (!id.safeParse(workspaceId).success) throw new ApiError("NOT_FOUND");
  return [workspaceId, user.id];
}
export const POST = withApi(async (request, context) => {
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  const args = await scope(context);
  if (!(await limit("chat-upload:" + args[1], 30, 10))) throw new ApiError("RATE_LIMITED");
  const params = validate(
    z.strictObject({
      conversationId: id,
      name: z.string().min(1).max(255),
      purpose: z.enum(["image", "attachment"]),
    }),
    Object.fromEntries(new URL(request.url).searchParams),
  );
  return upload(...args, params, request);
});
export const GET = withApi(async (request, context) =>
  download(...(await scope(context)), validate(id, new URL(request.url).searchParams.get("id"))),
);
