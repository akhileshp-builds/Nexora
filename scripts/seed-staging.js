import mongoose from "mongoose";
import { User } from "../src/features/identity/server/models/user.model.js";
import { protect } from "../src/features/identity/server/services/account.service.js";
import { Workspace, Membership } from "../src/features/workspaces/server/models/workspace.model.js";
import { roles } from "../src/features/workspaces/permissions.js";
import { Project } from "../src/features/projects/server/project.model.js";
import { ProjectMembership } from "../src/features/projects/server/project-access.model.js";
import { Task } from "../src/features/tasks/server/task.model.js";
import { WorkSession } from "../src/features/time/server/work-session.model.js";
import { syncProject } from "../src/features/chat/server/rooms.js";
import { personas, workspaceName, emailFor, passwords } from "./uat.js";

export async function seed(env) {
  const db = mongoose.connection.db;
  if (env.NEXORA_ENV !== "staging" || db.databaseName !== "nexora_staging")
    throw Error("Staging only");
  const credentials = passwords(env);
  const marker = db.collection("nexora_migrations");
  const _id = "020-synthetic-uat";
  if (await marker.findOne({ _id })) return false;
  const hashes = {};
  for (const role of personas) hashes[role] = await protect(credentials[role]);
  return mongoose.connection.transaction(async (session) => {
    if (await Workspace.exists({ name: workspaceName }).session(session))
      throw Error("Name conflict");
    const [space] = await Workspace.create([{ name: workspaceName }], { session });
    const workspaceId = space._id;
    await marker.insertOne({ _id, workspaceId, appliedAt: new Date() }, { session });
    const ids = {};
    for (const role of personas) {
      const [person] = await User.create(
        [
          {
            displayName: "UAT " + role,
            emailKey: emailFor(role),
            status: "active",
            verifiedAt: new Date(),
            passwordHash: hashes[role],
          },
        ],
        { session },
      );
      ids[role] = person._id;
      await Membership.create(
        [{ workspaceId, userId: person._id, joinedAt: new Date(), role, permissions: roles[role] }],
        { session },
      );
    }
    const [project] = await Project.create(
      [
        {
          workspaceId,
          name: "UAT Flight",
          key: "uat20",
          createdBy: ids.admin,
          leadId: ids.manager,
          generation: 1,
          taskSequence: 1,
        },
      ],
      { session },
    );
    const scope = { workspaceId, projectId: project._id };
    for (const role of personas)
      await ProjectMembership.create(
        [
          {
            ...scope,
            userId: ids[role],
            role: role === "manager" ? "lead" : role === "viewer" ? "viewer" : "contributor",
            generation: 1,
            joinedAt: new Date(),
          },
        ],
        { session },
      );
    await syncProject(project, session);
    const [task] = await Task.create(
      [
        {
          ...scope,
          key: "uat20-1",
          title: "UAT handoff",
          assignee: ids.member,
          reporter: ids.manager,
          reviewer: ids.manager,
          type: "Task",
          status: "Backlog",
          priority: "High",
          hours: 2,
          blocked: false,
          position: 0,
        },
      ],
      { session },
    );
    const at = (t) => new Date("2025-01-15T" + t + ":00Z");
    await WorkSession.create(
      [
        {
          ...scope,
          taskId: task._id,
          userId: ids.member,
          version: 4,
          open: false,
          state: "Completed",
          checkInAt: at("09:00"),
          checkoutAt: at("11:00"),
          summary: "Synthetic acceptance fixture",
          intervals: [
            { start: at("09:00"), end: at("10:00") },
            { start: at("10:30"), end: at("11:00") },
          ],
        },
      ],
      { session },
    );
    return true;
  });
}
