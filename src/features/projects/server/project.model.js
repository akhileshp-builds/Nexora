import "server-only";
import mongoose from "mongoose";
const id = { type: mongoose.Schema.Types.ObjectId, required: true };
const schema = new mongoose.Schema(
  {
    workspaceId: id,
    name: { type: String, required: true },
    key: { type: String, required: true },
    leadId: id,
    generation: { type: Number, required: true },
    status: {
      type: String,
      enum: ["active", "planned", "completed", "on-hold"],
      default: "active",
    },
    description: { type: String, default: "" },
    priority: { type: String, enum: ["low", "normal", "high", "urgent"], default: "normal" },
    visibility: { type: String, enum: ["private", "workspace"], default: "private" },
    createdBy: mongoose.Schema.Types.ObjectId,
    startAt: Date,
    folderId: { type: mongoose.Schema.Types.ObjectId, default: null },
    archivedAt: { type: Date, default: null },
    taskSequence: Number,
    version: { type: Number, default: 1 },
    dueAt: Date,
  },
  { timestamps: true },
);
schema.index({ workspaceId: 1, key: 1 }, { unique: true });
schema.index({ workspaceId: 1, leadId: 1, generation: 1, status: 1 });
schema.index({ workspaceId: 1, visibility: 1, archivedAt: 1 });
export const Project = mongoose.models.Project ?? mongoose.model("Project", schema);
