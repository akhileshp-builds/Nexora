import "server-only";
import mongoose from "mongoose";
export const revision = "020-indexes-catalog";
export async function requireMigration() {
  if (!(await mongoose.connection.db.collection("nexora_migrations").findOne({ _id: revision })))
    throw Error("Database migration required");
}
