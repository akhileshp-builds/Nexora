import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { randomBytes } from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { setTimeout as wait } from "node:timers/promises";
import assert from "node:assert/strict";
import { migrate, inspectDatabase } from "../scripts/migrate.js";
import { seed } from "../scripts/seed-staging.js";
import { personas } from "../scripts/uat.js";
import { smoke } from "./staging-smoke.mjs";
const db = await MongoMemoryReplSet.create({
  binary: { version: "7.0.14" },
  replSet: { count: 1 },
});
const uri = db.getUri("nexora_staging");
const secret = () => randomBytes(32).toString("hex");
const origin = "http://127.0.0.1:3294";
const fixture = {
  VERCEL_AUTOMATION_BYPASS_SECRET: secret(),
  NEXORA_ENV: "staging",
  BROWSER_CHANNEL: process.env.BROWSER_CHANNEL,
};
for (const role of personas) fixture["UAT_" + role.toUpperCase() + "_PASSWORD"] = secret();
let app;
try {
  await mongoose.connect(uri, { autoIndex: false, autoCreate: false });
  await assert.rejects(inspectDatabase);
  await migrate();
  await migrate();
  await inspectDatabase();
  await assert.rejects(seed({ ...fixture, NEXORA_ENV: "production" }));
  const attempts = await Promise.allSettled([seed(fixture), seed(fixture)]);
  assert.equal(attempts.filter((r) => r.status === "fulfilled" && r.value === true).length, 1);
  assert.equal(await mongoose.connection.db.collection("users").countDocuments(), 4);
  assert.equal(await seed(fixture), false);
  console.log("Migration and fixture replay passed");
  app = spawn(
    process.execPath,
    [
      fileURLToPath(import.meta.resolve("next/dist/bin/next")),
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3294",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        VERCEL: "",
        NEXORA_ENV: "development",
        APP_ORIGIN: origin,
        NEXTAUTH_URL: origin,
        NEXTAUTH_SECRET: secret(),
        MONGODB_URI: uri,
        ABLY_API_KEY: "",
        CRON_SECRET: secret(),
        SENTRY_DSN: "",
        RESEND_API_KEY: "",
        MAIL_FROM: "",
        VAPID_PRIVATE_KEY: "",
      },
    },
  );
  for (let n = 0; n < 60; n++) {
    if (app.exitCode !== null) throw Error("Local server unavailable");
    if ((await fetch(origin + "/api/v1/health").catch(() => null))?.ok) break;
    await wait(250);
  }
  assert.equal((await fetch(origin + "/api/internal/readiness")).status, 403);
  await smoke(origin, fixture, true);
} finally {
  app?.kill();
  await mongoose.disconnect();
  await db.stop();
}
