import "server-only";
import { assertTarget } from "./release.js";
import { z } from "zod";

const origin = z.string().refine((value) => {
  const url = URL.parse(value);
  return url !== null && ["http:", "https:"].includes(url.protocol) && url.origin === value;
});
const databaseUri = z.string().regex(/^mongodb(?:\+srv)?:\/\/[^\s/?#]+\/[^\s/?#]+(?:\?[^\s#]+)?$/);

export function getConfig(source = process.env) {
  const result = z
    .object({ APP_ORIGIN: origin, MONGODB_URI: databaseUri })
    .safeParse({ APP_ORIGIN: source.APP_ORIGIN, MONGODB_URI: source.MONGODB_URI });
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path[0]);
    throw new Error("Missing or invalid configuration: " + names.join(", "));
  }
  assertTarget(source);
  return result.data;
}
