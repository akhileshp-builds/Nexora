import "server-only";
import { Rest } from "ably";
import { ApiError } from "@/server/http/errors";
let client;
export function ably() {
  const key = process.env.ABLY_API_KEY;
  if (!key || !key.includes(":")) throw new ApiError("UNAVAILABLE");
  return (client ??= new Rest({
    key,
    logLevel: 0,
    httpRequestTimeout: 5000,
    httpMaxRetryCount: 1,
  }));
}
export async function publish(channel, event) {
  const channels = ably().channels;
  try {
    await channels.get(channel).publish({ id: event.eventId, name: event.type, data: event });
  } finally {
    channels.release(channel);
  }
}
