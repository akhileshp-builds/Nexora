import "server-only";
import mongoose from "mongoose";
const id = { type: mongoose.Schema.Types.ObjectId, required: true };
const schema = new mongoose.Schema(
  {
    workspaceId: id,
    projectId: id,
    creator: id,
    name: { type: String, required: true },
    goal: { type: String, required: true },
    start: String,
    end: String,
    state: { type: String, enum: ["planned", "active", "completed"], default: "planned" },
    startedAt: Date,
    completedAt: Date,
    initial: Number,
    total: Number,
    done: Number,
    carryTo: mongoose.Schema.Types.ObjectId,
  },
  { timestamps: true },
);
schema.index(
  { workspaceId: 1, projectId: 1, state: 1 },
  { unique: true, partialFilterExpression: { state: "active" } },
);
schema.index({ workspaceId: 1, projectId: 1, completedAt: -1 });
export const Sprint = mongoose.models.Sprint ?? mongoose.model("Sprint", schema);
