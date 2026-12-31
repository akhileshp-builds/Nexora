import "server-only";
import { connectDatabase } from "@/server/db/connection";
import { prepare } from "@/features/workspaces/server/models/workspace.model";
import { drain } from "./outbox.service";
import { ably, publish } from "./ably";
export async function flush(options) {
  ably();
  await connectDatabase();
  await prepare();
  const result = await drain(publish, options);
  if (result.failed)
    console.warn(JSON.stringify({ event: "realtime.deliveryFailed", count: result.failed }));
  return result;
}
