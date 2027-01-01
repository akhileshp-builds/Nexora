import mongoose from "mongoose";
import { assertTarget, checkRelease, hosted } from "../src/server/env/release.js";
import { migrate, inspectDatabase } from "./migrate.js";
import { seed } from "./seed-staging.js";
const [action, confirmation] = process.argv.slice(2);
const env = process.env;
try {
  assertTarget();
  if (!hosted() || !["check", "seed", "migrate"].includes(action)) throw Error();
  if (action === "check") {
    try {
      checkRelease();
    } catch (error) {
      console.error(error.message);
      throw error;
    }
  } else if (
    confirmation !== "--target=" + env.NEXORA_ENV ||
    (action === "seed" && env.NEXORA_ENV !== "staging")
  )
    throw Error();
  await mongoose.connect(env.MONGODB_URI, {
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000,
  });
  if (mongoose.connection.name !== "nexora_" + env.NEXORA_ENV) throw Error();
  if (action === "migrate") await migrate();
  else {
    await inspectDatabase();
    if (action === "seed" && !(await seed(env))) console.log("Existing fixture preserved.");
  }
  console.log("Release operation completed.");
} catch {
  console.error(
    "Release operation failed. Check environment, target, permissions, schema and replica status.",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
