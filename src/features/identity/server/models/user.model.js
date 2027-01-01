import "server-only";
import { hosted } from "../../../../server/env/release.js";
import { requireMigration } from "../../../../server/db/release.js";
import mongoose from "mongoose";
const schema = new mongoose.Schema(
  {
    emailKey: { type: String, required: true, unique: true },
    displayName: String,
    designation: String,
    department: String,
    image: String,
    preferences: mongoose.Schema.Types.Mixed,
    settingsVersion: { type: Number, default: 0 },
    pendingEmail: String,
    emailDigest: String,
    emailExpiry: Date,
    passwordHash: String,
    workspaceId: mongoose.Schema.Types.ObjectId,
    role: { type: String, enum: ["owner", "member"] },
    status: { type: String, enum: ["invited", "pending", "active", "disabled"], required: true },
    verifiedAt: Date,
    digest: String,
    purpose: String,
    expiresAt: Date,
    sessions: [{ _id: false, hash: String, expiresAt: Date, lastSeenAt: Date, remember: Boolean }],
  },
  { timestamps: true },
);
schema.index({ role: 1 }, { unique: true, partialFilterExpression: { role: "owner" } });
schema.index({ digest: 1 }, { unique: true, sparse: true });
export const User = mongoose.models.User ?? mongoose.model("User", schema);
const limits = new mongoose.Schema({
  _id: String,
  count: Number,
  expiresAt: { type: Date, expires: 0 },
});
export const Limit = mongoose.models.AuthLimit ?? mongoose.model("AuthLimit", limits);
let indexes;
export function ensureIndexes() {
  return (indexes ??= (
    hosted() ? requireMigration() : Promise.all([User.createIndexes(), Limit.createIndexes()])
  ).catch((error) => {
    indexes = null;
    throw error;
  }));
}
