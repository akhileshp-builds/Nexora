import { sprintCommands } from "../../planning/schemas/planning.schema.js";
import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
const name = z.string().trim().min(1).max(80);
const date = z.iso.date().nullable();
const fields = {
  name,
  key: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .transform((v) => v.normalize("NFKC").toLowerCase()),
  description: z.string().max(4000),
  startAt: date,
  dueAt: date,
  priority: z.enum(["low", "normal", "high", "urgent"]),
  status: z.enum(["active", "planned", "completed", "on-hold"]),
  visibility: z.enum(["private", "workspace"]),
  folderId: id.nullable(),
};
export const projectCommands = z.discriminatedUnion("action", [
  ...sprintCommands,
  z.strictObject({ action: z.literal("create"), ...fields }),
  z.strictObject({
    action: z.literal("edit"),
    projectId: id,
    version: z.number().int().positive(),
    ...fields,
    managerId: id,
  }),
  ...["archive", "restore"].map((action) =>
    z.strictObject({
      action: z.literal(action),
      projectId: id,
      version: z.number().int().positive(),
    }),
  ),
  z.strictObject({
    action: z.literal("member"),
    projectId: id,
    userId: id,
    role: z.enum(["contributor", "viewer", "remove"]),
  }),
  z.strictObject({
    action: z.literal("folder"),
    projectId: id.nullable(),
    folderId: id.nullable(),
    parentId: id.nullable(),
    name,
  }),
  z.strictObject({
    action: z.literal("milestone"),
    projectId: id,
    milestoneId: id.nullable(),
    name,
    dueAt: z.iso.date(),
    complete: z.boolean(),
  }),
]);
