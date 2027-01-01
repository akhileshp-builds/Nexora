import "server-only";
import { hosted } from "../../../../server/env/release.js";
import { requireMigration } from "../../../../server/db/release.js";
import mongoose from "mongoose";
import { Project } from "../../../projects/server/project.model.js";
import { prepareProjectIndexes } from "../../../projects/server/project-access.model.js";
import { roles, permissions } from "../../permissions.js";
const { Schema } = mongoose;
const id = { type: Schema.Types.ObjectId, required: true };
const access = {
  workspaceId: id,
  role: { type: String, enum: Object.keys(roles), required: true },
  permissions: [{ type: String, enum: Object.keys(permissions) }],
  version: { type: Number, default: 1 },
};
function model(name, fields, indexes = []) {
  if (mongoose.models[name]) return mongoose.models[name];
  const schema = new Schema(fields, { timestamps: true, strict: "throw" });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.model(name, schema);
}
export const Workspace = model("Workspace", {
  name: { type: String, required: true },
  logo: String,
  policy: mongoose.Schema.Types.Mixed,
  revision: { type: Number, default: 0 },
});
export const Membership = model(
  "Membership",
  {
    ...access,
    userId: id,
    joinedAt: Date,
    generation: { type: Number, default: 1 },
    status: { type: String, enum: ["active", "suspended", "removed"], default: "active" },
  },
  [[{ workspaceId: 1, userId: 1 }, { unique: true }], [{ userId: 1, status: 1 }]],
);
export const Invitation = model(
  "Invitation",
  {
    ...access,
    emailKey: { type: String, required: true },
    inviterId: id,
    digest: { type: String, unique: true, required: true },
    expiresAt: { type: Date, required: true },
    status: {
      type: String,
      enum: ["pending", "accepted", "cancelled", "expired"],
      default: "pending",
    },
  },
  [
    [
      { workspaceId: 1, emailKey: 1 },
      { unique: true, partialFilterExpression: { status: "pending" } },
    ],
    [{ emailKey: 1, status: 1 }],
  ],
);
export const Role = model("Role", { _id: String, permissions: [String] });
export const Permission = model("Permission", { _id: String, label: String });
export const AuditLog = model(
  "AuditLog",
  {
    workspaceId: id,
    actorId: id,
    event: String,
    targetId: id,
    role: String,
    permissions: [String],
  },
  [[{ workspaceId: 1, createdAt: -1 }]],
);
import { Task, TaskComment } from "../../../tasks/server/task.model.js";
import { WorkSession, WorkEvent } from "../../../time/server/work-session.model.js";
import {
  Outbox,
  ChannelSequence,
  ConversationGrant,
} from "../../../realtime/server/outbox.model.js";
import { Direct, Message, Pulse, ChatFile } from "../../../chat/server/chat.model.js";
import {
  Notification,
  Announcement,
  NotificationPreference,
} from "../../../notifications/server/notification.model.js";
import { Sheet, SheetRow, SheetRevision } from "../../../resources/server/sheet.model.js";
import { Library } from "../../../discovery/server/library.model.js";
import { Sprint } from "../../../planning/server/sprint.model.js";
let setup;
export async function initializeCatalog() {
  await prepareProjectIndexes();
  await Promise.all(
    [
      Workspace,
      Membership,
      Invitation,
      AuditLog,
      Role,
      Permission,
      Project,
      Sprint,
      Task,
      TaskComment,
      WorkSession,
      WorkEvent,
      Direct,
      ChatFile,
      Message,
      Pulse,
      Notification,
      Announcement,
      NotificationPreference,
      Library,
      Sheet,
      SheetRow,
      SheetRevision,
      Outbox,
      ChannelSequence,
      ConversationGrant,
    ].map((type) => type.createIndexes()),
  );
  for (const [key, label] of Object.entries(permissions))
    await Permission.updateOne({ _id: key }, { $set: { label } }, { upsert: true });
  for (const [key, list] of Object.entries(roles))
    await Role.updateOne({ _id: key }, { $set: { permissions: list } }, { upsert: true });
}
export function prepare() {
  return (setup ??= (hosted() ? requireMigration() : initializeCatalog()).catch((error) => {
    setup = null;
    throw error;
  }));
}
