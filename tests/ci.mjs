import { MongoMemoryReplSet } from "mongodb-memory-server-core";
import mongoose from "mongoose";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const db = await MongoMemoryReplSet.create({
  binary: { version: "7.0.14" },
  replSet: { count: 1 },
});
try {
  const uri = db.getUri("nexora_test");
  await mongoose.connect(uri);
  await mongoose.connection.db.createCollection("fixtures");
  await mongoose.disconnect();
  const result = spawnSync(
    process.execPath,
    [
      fileURLToPath(new URL("./vitest.mjs", import.meta.resolve("vitest/package.json"))),
      "run",
      "--maxWorkers=2",
      "--testTimeout=20000",
    ],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        NEXORA_ENV: "development",
        NEXORA_TEST_MONGODB_URI: uri,
        MONGODB_URI: "",
        ABLY_API_KEY: "",
        RESEND_API_KEY: "",
        SENTRY_DSN: "",
      },
    },
  );
  process.exitCode = result.status ?? 1;
} finally {
  await mongoose.disconnect();
  await db.stop();
}
