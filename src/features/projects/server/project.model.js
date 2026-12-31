import "server-only";
import mongoose from "mongoose";
import { getModel } from "@/server/db/connection";
const id = { type: mongoose.Schema.Types.ObjectId, required: true };
const schema = new mongoose.Schema(
  {
    workspaceId: id,
    name: { type: String, required: true },
    key: { type: String, required: true },
    leadId: id,
    generation: { type: Number, required: true },
    status: { type: String, default: "active" },
    dueAt: Date,
  },
  { timestamps: true },
);
schema.index({ workspaceId: 1, key: 1 }, { unique: true });
schema.index({ workspaceId: 1, leadId: 1, generation: 1, status: 1 });
export const Project = getModel("Project", schema);
