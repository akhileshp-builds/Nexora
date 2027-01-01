import { requireScheduler } from "@/server/auth/scheduler";
import { connectDatabase } from "@/server/db/connection";
import { requireMigration } from "@/server/db/release";
import { checkRelease } from "@/server/env/release";
import { withApi } from "@/server/http/response";
import { ApiError } from "@/server/http/errors";
export const dynamic = "force-dynamic";
export const GET = withApi(async (request) => {
  requireScheduler(request);
  try {
    checkRelease();
    await connectDatabase();
    await requireMigration();
    return { status: "ready" };
  } catch {
    throw new ApiError("UNAVAILABLE");
  }
});
