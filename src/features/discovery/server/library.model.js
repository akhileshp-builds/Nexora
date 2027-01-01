import "server-only";
import mongoose from "mongoose";
const id = mongoose.Schema.Types.ObjectId;
const ref = new mongoose.Schema({ kind: String, id, link: String, at: Date }, { _id: false });
const library = new mongoose.Schema({
  workspaceId: id,
  userId: id,
  generation: Number,
  revision: Number,
  limit: { type: Number, default: 30 },
  stars: [ref],
  recent: [ref],
});
library.index({ workspaceId: 1, userId: 1, generation: 1 }, { unique: true });
export const Library = mongoose.models.Library ?? mongoose.model("Library", library);
