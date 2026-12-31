import "server-only";
import Credentials from "next-auth/providers/credentials";
import { getServerSession } from "next-auth";
import { connectDatabase } from "@/server/db/connection";
import { ensureIndexes } from "@/features/identity/server/models/user.model";
import { login, current, revoke, limit } from "@/features/identity/server/services/account.service";

export function configured() {
  const { APP_ORIGIN, NEXTAUTH_URL, NEXTAUTH_SECRET } = process.env;
  return !!(
    NEXTAUTH_SECRET?.length >= 32 &&
    APP_ORIGIN &&
    NEXTAUTH_URL === APP_ORIGIN &&
    (/^https:\/\//.test(APP_ORIGIN) ||
      /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(APP_ORIGIN))
  );
}
export async function ready() {
  if (!configured()) throw new Error("Auth unavailable");
  await connectDatabase();
  await ensureIndexes();
}
export const options = {
  providers: [
    Credentials({
      credentials: { email: {}, password: { type: "password" }, remember: {} },
      async authorize(credentials) {
        await ready();
        if (!(await limit("credentials", 300, 1))) return null;
        return login(credentials);
      },
    }),
  ],
  pages: { signIn: "/login", error: "/login" },
  session: { strategy: "jwt", maxAge: 30 * 86400 },
  useSecureCookies: process.env.APP_ORIGIN?.startsWith("https://"),
  callbacks: {
    async jwt({ token, user }) {
      if (user) return { sub: user.id, sid: user.sid };
      await ready();
      const account = await current(token);
      if (!account) throw new Error("Session unavailable");
      return {
        sub: account.id,
        sid: token.sid,
        role: account.role,
        name: account.displayName,
        workspaceId: String(account.workspaceId),
      };
    },
    session({ session, token }) {
      return {
        expires: session.expires,
        user: { id: token.sub, name: token.name, role: token.role, workspaceId: token.workspaceId },
      };
    },
  },
  events: {
    async signOut({ token }) {
      await ready();
      await revoke(token);
    },
  },
  logger: {
    error() {
      console.error(JSON.stringify({ event: "auth.error" }));
    },
    warn() {},
    debug() {},
  },
};
export async function sessionUser() {
  if (!configured()) return null;
  return (await getServerSession(options))?.user ?? null;
}
