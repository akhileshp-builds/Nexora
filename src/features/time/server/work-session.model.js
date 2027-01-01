import "server-only";
import mongoose from "mongoose";
const id = mongoose.Schema.Types.ObjectId;
const interval = new mongoose.Schema({ start: Date, end: Date }, { _id: false });
const work = new mongoose.Schema(
  {
    workspaceId: { type: id, required: true },
    userId: { type: id, required: true },
    projectId: { type: id, required: true },
    taskId: id,
    state: { type: String, enum: ["Working", "Paused", "Completed"], required: true },
    open: Boolean,
    version: Number,
    checkInAt: Date,
    checkoutAt: Date,
    intervals: [interval],
    summary: String,
    blockers: String,
    nextSteps: String,
    corrections: [
      {
        index: Number,
        before: interval,
        after: interval,
        reason: String,
        status: String,
        requestedAt: Date,
        decidedAt: Date,
        decidedBy: id,
      },
    ],
    pending: Boolean,
  },
  { timestamps: true },
);
work.index(
  { workspaceId: 1, userId: 1 },
  { unique: true, partialFilterExpression: { open: true } },
);
work.index({ workspaceId: 1, userId: 1, checkInAt: -1 });
work.index({ checkInAt: 1 }, { partialFilterExpression: { open: true } });
work.index({ workspaceId: 1, pending: 1, projectId: 1 });
work.index({ workspaceId: 1, projectId: 1, userId: 1 });
work.index({ workspaceId: 1, projectId: 1, checkInAt: 1 });
work.index({ workspaceId: 1, taskId: 1, userId: 1 });
const event = new mongoose.Schema({
  workspaceId: id,
  actorId: id,
  sessionId: id,
  action: String,
  at: Date,
  requestId: String,
  digest: String,
  version: Number,
  state: String,
});
event.index({ workspaceId: 1, actorId: 1, requestId: 1 }, { unique: true });
event.index({ workspaceId: 1, sessionId: 1, at: 1 });
event.index({ workspaceId: 1, at: -1 });
export const WorkSession = mongoose.models.WorkSession || mongoose.model("WorkSession", work);
export const WorkEvent = mongoose.models.WorkEvent || mongoose.model("WorkEvent", event);
