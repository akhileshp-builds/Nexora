import { it, expect } from "vitest";
import { getConfig } from "@/server/env/config";
const valid = {
  APP_ORIGIN: "http://localhost:3000",
  MONGODB_URI: "mongodb://localhost:27017/nexora",
};
it("reports only keys for invalid settings", () =>
  expect(() => getConfig({ APP_ORIGIN: "sensitive" })).toThrow(
    /^Missing or invalid configuration: APP_ORIGIN, MONGODB_URI$/,
  ));
it("returns only approved keys", () =>
  expect(getConfig({ ...valid, SECRET: "private" })).toEqual(valid));
it.each(["", "http://secret", "mongodb://secret", "mongodb://host/db name"])(
  "rejects invalid database settings without leaking values",
  (uri) => {
    expect(() => getConfig({ ...valid, MONGODB_URI: uri })).toThrow(
      /^Missing or invalid configuration: MONGODB_URI$/,
    );
  },
);
it("requires a bare origin", () =>
  expect(() => getConfig({ ...valid, APP_ORIGIN: "https://example.org/path" })).toThrow(
    /APP_ORIGIN/,
  ));
