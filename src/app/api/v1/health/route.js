import { withApi } from "@/server/http/response";
export const dynamic = "force-dynamic";
export const GET = withApi(() => ({ status: "ok" }));
