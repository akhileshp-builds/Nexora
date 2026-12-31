import { requireScheduler } from "@/server/auth/scheduler";
import { withApi } from "@/server/http/response";
import { flush } from "@/features/realtime/server/worker";
export const maxDuration = 60;
export const GET = withApi(async (request) => {
  requireScheduler(request);
  return flush({ limit: 150, budget: 35000 });
});
