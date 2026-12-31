import "server-only";
import mongoose from "mongoose";
import { Task, TaskComment } from "./task.model.js";
export async function projectTasks(scope) {
  const tasks = await Task.find(scope).sort({ position: 1 }).lean();
  const comments = await TaskComment.find(scope).sort({ createdAt: 1 }).lean();
  return { tasks, comments };
}
export async function taskList(workspaceId, projects, assignee) {
  const rows = await Task.find({
    workspaceId,
    projectId: { $in: projects.filter((p) => !p.archivedAt).map((p) => p._id) },
    ...(assignee ? { assignee } : {}),
  })
    .select("key title projectId type status due priority blocked labels assignee")
    .sort({ updatedAt: -1 })
    .lean();
  return JSON.parse(JSON.stringify(rows));
}
export async function taskCounts(workspaceId, projects) {
  const rows = await Task.aggregate([
    {
      $match: {
        workspaceId: new mongoose.Types.ObjectId(workspaceId),
        projectId: { $in: projects.map((p) => p._id) },
      },
    },
    { $group: { _id: { project: "$projectId", status: "$status" }, n: { $sum: 1 } } },
  ]);
  const counts = new Map(projects.map((p) => [String(p._id), { total: 0 }]));
  for (const { _id, n } of rows) {
    const count = counts.get(String(_id.project));
    count[_id.status] = n;
    count.total += n;
  }
  return counts;
}
