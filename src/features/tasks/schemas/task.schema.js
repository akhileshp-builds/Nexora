import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
import { statuses, priorities, types } from "../workflow.js";
const fields = z
  .strictObject({
    title: z.string().trim().min(1).max(180),
    description: z.string().max(16000),
    type: z.enum(types),
    priority: z.enum(priorities),
    assignee: id.nullable(),
    reviewer: id.nullable(),
    blocked: z.boolean(),
    start: z.iso.date().nullable(),
    due: z.iso.date().nullable(),
    reviewDate: z.iso.date().nullable().optional(),
    hours: z.number().min(0).max(100000).nullable(),
    labels: z.array(z.string().trim().min(1).max(40)).max(30),
    parent: id.nullable(),
    dependencies: z.array(id).max(50),
    attachments: z
      .array(
        z
          .string()
          .max(2048)
          .url()
          .regex(/^https:\/\//i),
      )
      .max(20),
  })
  .refine(
    (f) =>
      (!f.start || !f.due || f.start <= f.due) &&
      (!f.reviewDate ||
        (f.reviewer &&
          (!f.start || f.start <= f.reviewDate) &&
          (!f.due || f.reviewDate <= f.due))) &&
      new Set(f.dependencies).size === f.dependencies.length &&
      Boolean(f.parent) === (f.type === "Subtask") &&
      (!f.reviewer || f.reviewer !== f.assignee),
  );
const target = { projectId: id, taskId: id, version: z.number().int().positive() };
export const taskCommands = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), projectId: id, fields }),
  z.strictObject({ action: z.literal("edit"), ...target, fields }),
  z.strictObject({ action: z.literal("reviewer"), ...target, reviewer: id }),
  z.strictObject({
    action: z.literal("move"),
    ...target,
    status: z.enum(statuses),
    index: z.number().int().nonnegative().optional(),
    reason: z.string().trim().max(500).optional(),
  }),
  z.strictObject({
    action: z.literal("comment"),
    ...target,
    body: z.string().trim().min(1).max(4000),
    mentions: z.array(id).max(20),
  }),
]);
