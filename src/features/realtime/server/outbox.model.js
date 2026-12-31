import "server-only";
import mongoose from "mongoose";
const { Schema } = mongoose;
const outbox = new Schema(
  {
    _id: String,
    channel: { type: String, required: true },
    event: { type: Schema.Types.Mixed, required: true },
    availableAt: Date,
    lease: String,
    attempts: { type: Number, default: 0 },
    deliveredAt: Date,
  },
  { timestamps: true, minimize: false },
);
outbox.index({ deliveredAt: 1, availableAt: 1 });
outbox.index({ deliveredAt: 1 }, { expireAfterSeconds: 604800 });
const sequence = new Schema({ _id: String, value: Number });
const grant = new Schema(
  {
    workspaceId: Schema.Types.ObjectId,
    userId: Schema.Types.ObjectId,
    generation: Number,
    conversationId: Schema.Types.ObjectId,
    presenceId: Schema.Types.ObjectId,
    active: Boolean,
  },
  { timestamps: true },
);
grant.index({ workspaceId: 1, userId: 1, conversationId: 1 }, { unique: true });
export const ConversationGrant =
  mongoose.models.ConversationGrant || mongoose.model("ConversationGrant", grant);
export const Outbox = mongoose.models.Outbox || mongoose.model("Outbox", outbox);
export const ChannelSequence =
  mongoose.models.ChannelSequence || mongoose.model("ChannelSequence", sequence);
