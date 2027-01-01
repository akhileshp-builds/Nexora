import "server-only";
import { Sprint } from "./sprint.model.js";
import { Task } from "../../tasks/server/task.model.js";
import { ApiError } from "../../../server/http/errors.js";
function check(value, code = "CONFLICT") {
  if (!value) throw new ApiError(code);
}
// Called only inside executeProject's serialized project write transaction.
export async function planSprint(project, actor, c, session) {
  check(actor.role !== "viewer", "FORBIDDEN");
  check(project.version === c.version);
  const scope = { workspaceId: project.workspaceId, projectId: project._id };
  if (c.action === "sprint-create") {
    check(c.start <= c.end, "INVALID_REQUEST");
    await Sprint.create(
      [{ ...scope, creator: actor.userId, name: c.name, goal: c.goal, start: c.start, end: c.end }],
      { session },
    );
    return;
  }
  const sprint = await Sprint.findOne({ ...scope, _id: c.sprintId }).session(session);
  check(sprint, "NOT_FOUND");
  check(sprint.state !== "completed");
  const assigned = { ...scope, sprintId: sprint._id };
  const release = { $unset: { sprintId: 1 }, $inc: { version: 1 } };
  if (c.action === "sprint-assign") {
    const changed = await Task.updateOne(
      {
        ...scope,
        _id: c.taskId,
        version: c.taskVersion,
        type: { $ne: "Subtask" },
        status: { $ne: "Done" },
        sprintId: c.include ? null : sprint._id,
      },
      c.include ? { $set: { sprintId: sprint._id }, $inc: { version: 1 } } : release,
      { session },
    );
    check(changed.matchedCount);
    return;
  }
  if (c.action === "sprint-start") {
    check(
      sprint.state === "planned" &&
        !(await Sprint.exists({ ...scope, state: "active" }).session(session)),
    );
    await Task.updateMany({ ...assigned, status: "Done" }, release, { session });
    sprint.initial = await Task.countDocuments(assigned).session(session);
    sprint.startedAt = new Date();
    sprint.state = "active";
  } else {
    check(c.action === "sprint-complete" && sprint.state === "active");
    if (c.carryTo)
      check(
        await Sprint.exists({ ...scope, _id: c.carryTo, state: "planned" }).session(session),
        "NOT_FOUND",
      );
    sprint.total = await Task.countDocuments(assigned).session(session);
    sprint.done = await Task.countDocuments({ ...assigned, status: "Done" }).session(session);
    sprint.completedAt = new Date();
    sprint.state = "completed";
    sprint.carryTo = c.carryTo;
    if (c.carryTo)
      await Task.updateMany(
        { ...assigned, status: { $ne: "Done" } },
        { $set: { sprintId: c.carryTo }, $inc: { version: 1 } },
        { session },
      );
    await Task.updateMany(assigned, release, { session });
  }
  await sprint.save({ session });
}
