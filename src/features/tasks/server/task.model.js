import "server-only";
import mongoose from "mongoose";
import { statuses, types, priorities } from "../workflow.js";
const id = mongoose.Schema.Types.ObjectId;
const schema = new mongoose.Schema(
  {
    workspaceId: { type: id, required: true },
    projectId: { type: id, required: true },
    key: { type: String, required: true },
    title: { type: String, required: true },
    description: String,
    assignee: id,
    reporter: id,
    reviewer: id,
    type: { type: String, enum: types },
    priority: { type: String, enum: priorities },
    status: { type: String, enum: statuses, default: "Backlog" },
    blocked: Boolean,
    start: String,
    due: String,
    reviewDate: String,
    sprintId: id,
    hours: Number,
    labels: [String],
    parent: id,
    dependencies: [id],
    attachments: [String],
    position: Number,
    version: { type: Number, default: 1 },
    completedAt: Date,
  },
  { timestamps: true },
);
schema.index({ workspaceId: 1, projectId: 1, key: 1 }, { unique: true });
schema.index({ workspaceId: 1, projectId: 1, status: 1, position: 1 });
schema.index({ workspaceId: 1, assignee: 1, status: 1 });
schema.index({ workspaceId: 1, projectId: 1, title: 1 });
schema.index({ workspaceId: 1, projectId: 1, assignee: 1, status: 1, priority: 1 });
schema.index({ workspaceId: 1, projectId: 1, completedAt: 1 });
schema.index({ workspaceId: 1, projectId: 1, sprintId: 1, status: 1 });
schema.index({ workspaceId: 1, projectId: 1, due: 1 });
schema.index({ reviewDate: 1, status: 1 });
schema.index({ due: 1, status: 1 }, { partialFilterExpression: { due: { $gt: "" } } });
const comments = new mongoose.Schema(
  { workspaceId: id, projectId: id, taskId: id, author: id, body: String, mentions: [id] },
  { timestamps: true },
);
comments.index({ workspaceId: 1, projectId: 1, taskId: 1, createdAt: 1 });
export const Task = mongoose.models.Task || mongoose.model("Task", schema);
export const TaskComment = mongoose.models.TaskComment || mongoose.model("TaskComment", comments);
