import "server-only";
import mongoose from "mongoose";
const { Schema } = mongoose,
  id = Schema.Types.ObjectId;
const participant = new Schema(
  {
    userId: id,
    role: { type: String, enum: ["owner", "admin", "member", "viewer"] },
    baseline: Number,
    generation: Number,
    read: { type: Number, default: 0 },
    delivered: { type: Number, default: 0 },
    pinned: Boolean,
    muted: Boolean,
  },
  { _id: false },
);
const direct = new Schema(
  {
    workspaceId: id,
    pair: String,
    kind: { type: String, enum: ["group", "project"] },
    projectId: id,
    name: String,
    description: String,
    image: id,
    people: [participant],
    requester: id,
    requestEmail: String,
    state: { type: String, enum: ["pending", "accepted", "closed"] },
    version: { type: Number, default: 1 },
    lastSeq: { type: Number, default: 0 },
    baseline: { type: Number, default: 0 },
    presenceId: id,
  },
  { timestamps: true },
);
direct.index({ workspaceId: 1, pair: 1 }, { unique: true });
direct.index({ workspaceId: 1, "people.userId": 1, state: 1 });
const message = new Schema(
  {
    workspaceId: id,
    conversationId: id,
    senderId: id,
    seq: Number,
    clientId: String,
    digest: String,
    body: String,
    replyTo: Number,
    mentions: [id],
    attachment: id,
    pinned: Boolean,
    converted: [id],
    editedAt: Date,
    deletedAt: Date,
    reactions: [{ _id: false, userId: id, emoji: String }],
    version: { type: Number, default: 1 },
  },
  { timestamps: true },
);
message.index({ workspaceId: 1, conversationId: 1, seq: 1 }, { unique: true });
message.index({ workspaceId: 1, conversationId: 1, senderId: 1, clientId: 1 }, { unique: true });
const pulse = new Schema({
  workspaceId: id,
  userId: id,
  generation: Number,
  status: String,
  lastSeen: Date,
  typing: id,
  typingUntil: Date,
});
pulse.index({ workspaceId: 1, userId: 1 }, { unique: true });
const file = new Schema(
  {
    workspaceId: id,
    conversationId: id,
    uploader: id,
    key: String,
    name: String,
    size: Number,
    mime: String,
    digest: String,
    status: { type: String, enum: ["pending", "clean", "blocked"], default: "pending" },
    purpose: String,
    seq: Number,
    scannedAt: Date,
  },
  { timestamps: true },
);
file.index({ status: 1, createdAt: 1 });
export const ChatFile = mongoose.models.ChatFile || mongoose.model("ChatFile", file);
export const Direct = mongoose.models.Direct || mongoose.model("Direct", direct);
export const Message = mongoose.models.Message || mongoose.model("Message", message);
export const Pulse = mongoose.models.Pulse || mongoose.model("Pulse", pulse);
