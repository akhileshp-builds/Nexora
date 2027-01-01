import { assertTarget } from "../src/server/env/release.js";
import mongoose from "mongoose";
import { invite } from "../src/features/identity/server/services/account.service.js";
try {
  assertTarget();
  const { APP_ORIGIN, MONGODB_URI, OWNER_EMAIL, RESEND_API_KEY, MAIL_FROM } = process.env;
  if (
    !OWNER_EMAIL ||
    !MAIL_FROM ||
    !RESEND_API_KEY ||
    !MONGODB_URI ||
    new URL(APP_ORIGIN).origin !== APP_ORIGIN ||
    !/^https:\/\/|^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(APP_ORIGIN)
  )
    throw new Error();
  await mongoose.connect(MONGODB_URI, {
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000,
  });
  if (!(await invite(OWNER_EMAIL))) throw new Error();
  console.log("Owner invitation accepted by Resend.");
} catch {
  console.error("Bootstrap failed. Check configuration, existing owner and delivery.");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
