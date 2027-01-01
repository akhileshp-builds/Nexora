import "server-only";
import mongoose from "mongoose";
const id = { type: mongoose.Schema.Types.ObjectId, required: true };
function model(name, fields, indexes) {
  const schema = new mongoose.Schema(fields, { timestamps: true });
  for (const [keys, options] of indexes) schema.index(keys, options);
  return mongoose.models[name] ?? mongoose.model(name, schema);
}
export const ProjectMembership = model(
  "ProjectMembership",
  {
    workspaceId: id,
    projectId: id,
    userId: id,
    generation: Number,
    role: { type: String, enum: ["lead", "contributor", "viewer"] },
    joinedAt: Date,
  },
  [
    [{ workspaceId: 1, projectId: 1, userId: 1 }, { unique: true }],
    [{ workspaceId: 1, userId: 1, generation: 1 }],
  ],
);
export const Folder = model(
  "Folder",
  {
    workspaceId: id,
    projectId: { type: mongoose.Schema.Types.ObjectId, default: null },
    parentId: { type: mongoose.Schema.Types.ObjectId, default: null },
    name: String,
    nameKey: String,
  },
  [[{ workspaceId: 1, projectId: 1, parentId: 1, nameKey: 1 }, { unique: true }]],
);
export const Milestone = model(
  "Milestone",
  { workspaceId: id, projectId: id, name: String, dueAt: Date, completedAt: Date },
  [[{ workspaceId: 1, projectId: 1, dueAt: 1 }]],
);
export const ProjectActivity = model(
  "ProjectActivity",
  {
    workspaceId: id,
    projectId: id,
    actorId: id,
    event: String,
    taskKey: String,
    transition: String,
  },
  [[{ workspaceId: 1, projectId: 1, createdAt: -1 }]],
);
export async function prepareProjectIndexes() {
  await Promise.all(
    [ProjectMembership, Folder, Milestone, ProjectActivity].map((m) => m.createIndexes()),
  );
}
