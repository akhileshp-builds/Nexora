import "server-only";
import mongoose from "mongoose";
const id = mongoose.Schema.Types.ObjectId;
const notification = new mongoose.Schema(
  {
    workspaceId: id,
    userId: id,
    generation: Number,
    eventKey: String,
    deliveryId: { type: String, index: true, sparse: true },
    type: String,
    title: String,
    projectId: id,
    conversationId: id,
    announcementId: id,
    taskId: id,
    readAt: Date,
    acknowledgedAt: Date,
  },
  { timestamps: true },
);
notification.index({ workspaceId: 1, userId: 1, eventKey: 1 }, { unique: true });
notification.index({ workspaceId: 1, userId: 1, createdAt: -1 });
const announcement = new mongoose.Schema(
  {
    workspaceId: id,
    author: id,
    title: String,
    message: String,
    priority: String,
    audience: [id],
    attachments: [String],
    pinned: Boolean,
    publishAt: Date,
    expiresAt: Date,
    publishedAt: Date,
  },
  { timestamps: true },
);
announcement.index({ workspaceId: 1, pinned: -1, publishAt: -1 });
announcement.index({ publishedAt: 1, publishAt: 1 });
const preference = new mongoose.Schema({
  workspaceId: id,
  userId: id,
  sound: Boolean,
  browser: Boolean,
  subscription: { type: mongoose.Schema.Types.Mixed, select: false },
  disabled: [String],
});
preference.index({ workspaceId: 1, userId: 1 }, { unique: true });
export const Notification =
  mongoose.models.Notification || mongoose.model("Notification", notification);
export const Announcement =
  mongoose.models.Announcement || mongoose.model("Announcement", announcement);
export const NotificationPreference =
  mongoose.models.NotificationPreference || mongoose.model("NotificationPreference", preference);
