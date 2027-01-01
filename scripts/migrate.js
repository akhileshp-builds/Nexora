import mongoose from "mongoose";
import { User, Limit } from "../src/features/identity/server/models/user.model.js";
import { initializeCatalog } from "../src/features/workspaces/server/models/workspace.model.js";
import { revision, requireMigration } from "../src/server/db/release.js";

// No syncIndexes or drops. A failed run can be retried after resolving conflicts.
async function verifyIndexes() {
  for (const model of Object.values(mongoose.models)) {
    const { toCreate } = await model.diffIndexes();
    if (toCreate.length) throw Error("Missing required indexes");
  }
}
export async function migrate() {
  await User.createIndexes();
  await Limit.createIndexes();
  await initializeCatalog();
  await verifyIndexes();
  await mongoose.connection.db
    .collection("nexora_migrations")
    .updateOne({ _id: revision }, { $setOnInsert: { appliedAt: new Date() } }, { upsert: true });
}
export async function inspectDatabase() {
  await requireMigration();
  await verifyIndexes();
  await mongoose.connection.transaction(
    async (session) => {
      await User.findOne().select("_id").session(session).lean();
    },
    { readConcern: { level: "snapshot" } },
  );
}
