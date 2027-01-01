import { scheduledNotifications } from "@/features/notifications/server/notification.service";
import { connectDatabase } from "@/server/db/connection";
import { requireScheduler } from "@/server/auth/scheduler";
import { withApi } from "@/server/http/response";
import { flush } from "@/features/realtime/server/worker";
export const maxDuration = 60;
export const GET = withApi(async (request) => {
  requireScheduler(request);
  await connectDatabase();
  await scheduledNotifications();
  return flush({ limit: 150, budget: 35000 });
});
