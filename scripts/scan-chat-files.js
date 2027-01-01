import { assertTarget } from "../src/server/env/release.js";
import mongoose from "mongoose";
import { spawn } from "node:child_process";
import { ChatFile } from "../src/features/chat/server/chat.model.js";
import { verified } from "../src/features/chat/server/storage.js";
function scan(bytes) {
  return new Promise((resolve, reject) => {
    const proc = spawn("clamscan", ["--no-summary", "-"], {
      stdio: ["pipe", "ignore", "ignore"],
      windowsHide: true,
      timeout: 60000,
    });
    proc.once("error", reject);
    proc.stdin.on("error", reject);
    proc.once("close", (code) =>
      code === 0
        ? resolve("clean")
        : code === 1
          ? resolve("blocked")
          : reject(new Error("Scanner unavailable")),
    );
    proc.stdin.end(bytes);
  });
}
try {
  assertTarget();
  await mongoose.connect(process.env.MONGODB_URI, { autoIndex: false, autoCreate: false });
  for (const file of await ChatFile.find({ status: "pending" }).sort({ createdAt: 1 }).limit(50)) {
    try {
      const status = await scan(await verified(file));
      await ChatFile.updateOne(
        { _id: file._id, status: "pending", digest: file.digest },
        { $set: { status, scannedAt: new Date() } },
      );
    } catch {
      console.error("File remains quarantined");
      process.exitCode = 1;
    }
  }
} catch {
  console.error("Scan worker failed");
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
