import NextAuth from "next-auth";
import { options, configured } from "@/server/auth/options";
const handler = NextAuth(options);
async function auth(request, context) {
  if (!configured()) return new Response(null, { status: 503 });
  if (request.method === "POST" && request.headers.get("origin") !== process.env.APP_ORIGIN)
    return new Response(null, { status: 403 });
  return handler(request, context);
}
export { auth as GET, auth as POST };
