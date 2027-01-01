import "server-only";
import { monitor } from "@/server/logging/monitor";
import { connectDatabase } from "@/server/db/connection";
import { prepare } from "@/features/workspaces/server/models/workspace.model";
import { push } from "@/features/notifications/server/push";
import { drain } from "./outbox.service";
import { ably, publish } from "./ably";
export async function flush(options) {
  ably();
  await connectDatabase();
  await prepare();
  const result = await drain(async (channel, event) => {
    await publish(channel, event);
    try {
      await push(event);
    } catch {
      console.warn(JSON.stringify({ event: "notification.pushFailed" }));
    }
  }, options);
  if (result.failed) {
    await monitor("outbox.failure");
    console.warn(JSON.stringify({ event: "realtime.deliveryFailed", count: result.failed }));
  }
  return result;
}
