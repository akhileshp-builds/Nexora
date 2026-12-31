import { after } from "next/server";
import { getToken } from "next-auth/jwt";
import { withApi } from "@/server/http/response";
import { readJson } from "@/server/http/validation";
import { ApiError } from "@/server/http/errors";
import { ready, configured } from "@/server/auth/options";
import { schemas } from "@/features/identity/schemas/auth.schema";
import {
  signup,
  redeem,
  requestLink,
  limit,
  current,
  revoke,
} from "@/features/identity/server/services/account.service";

export const POST = withApi(async (request, context) => {
  const { action } = await context.params;
  if (!configured()) throw new ApiError("UNAVAILABLE");
  if (
    request.headers.get("origin") !== process.env.APP_ORIGIN ||
    request.headers.get("x-nexora") !== "1"
  )
    throw new ApiError("FORBIDDEN");
  if (!Object.hasOwn(schemas, action)) throw new ApiError("INVALID_REQUEST");
  const input = await readJson(request, schemas[action]);
  await ready();
  if (!(await limit("action:" + action, 120, 1))) throw new ApiError("RATE_LIMITED");
  const accepted = { accepted: true };
  if (["forgot", "resend"].includes(action)) {
    if (await limit(action + input.email, 3, 60))
      after(async () => {
        try {
          await requestLink(input.email, action === "forgot" ? "reset" : "verify");
        } catch {
          console.error(JSON.stringify({ event: "mail.failed" }));
        }
      });
    return accepted;
  }
  if (action === "signup") {
    if (!(await limit("signup" + input.token, 5)) || !(await signup(input)))
      throw new ApiError("INVALID_LINK");
    return accepted;
  }
  if (["reset", "verify"].includes(action)) {
    if (!(await redeem(input, action))) throw new ApiError("INVALID_LINK");
    return accepted;
  }
  const token = await getToken({ req: request, secret: process.env.NEXTAUTH_SECRET });
  const actor = await current(token);
  if (!actor) throw new ApiError("UNAUTHENTICATED");
  if (action !== "logout-all") throw new ApiError("FORBIDDEN");
  await revoke(token, true);
  return accepted;
});
