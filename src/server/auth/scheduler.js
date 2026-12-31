import "server-only";
import { timingSafeEqual } from "node:crypto";
import { ApiError } from "@/server/http/errors";

export function requireScheduler(request) {
  const secret = process.env.CRON_SECRET;
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + secret);
  if (!secret || actual.length !== expected.length || !timingSafeEqual(actual, expected))
    throw new ApiError("FORBIDDEN");
}
