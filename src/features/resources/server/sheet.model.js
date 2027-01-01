import "server-only";
import mongoose from "mongoose";
const id = mongoose.Schema.Types.ObjectId;
function model(name, fields, index, unique = false) {
  const schema = new mongoose.Schema(
    {
      workspaceId: { type: id, required: true },
      projectId: { type: id, default: null },
      ...fields,
    },
    { timestamps: true },
  );
  schema.index({ workspaceId: 1, projectId: 1, ...index }, unique ? { unique } : {});
  return mongoose.models[name] ?? mongoose.model(name, schema);
}
export const Sheet = model(
  "Sheet",
  {
    name: String,
    folderId: id,
    creator: id,
    generation: Number,
    access: String,
    columns: [mongoose.Schema.Types.Mixed],
    attachments: [String],
    version: Number,
    archived: Boolean,
    count: Number,
  },
  { archived: 1, updatedAt: -1 },
);
export const SheetRow = model(
  "SheetRow",
  { sheetId: id, position: Number, values: [String] },
  { sheetId: 1, position: 1 },
  true,
);
export const SheetRevision = model(
  "SheetRevision",
  { sheetId: id, version: Number, actor: id, action: String, count: Number },
  { sheetId: 1, version: -1 },
  true,
);
