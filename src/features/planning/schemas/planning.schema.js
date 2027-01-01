import { z } from "zod";
import { IANAZone } from "luxon";
import { id } from "../../workspaces/schemas/workspace.schema.js";
const base = { projectId: id, version: z.number().int().positive() };
const sprint = { ...base, sprintId: id };
export const sprintCommands = [
  z
    .strictObject({
      ...base,
      action: z.literal("sprint-create"),
      name: z.string().trim().min(1).max(80),
      goal: z.string().trim().min(1).max(500),
      start: z.iso.date(),
      end: z.iso.date(),
    })
    .refine((c) => c.start <= c.end),
  z.strictObject({
    ...sprint,
    action: z.literal("sprint-assign"),
    taskId: id,
    taskVersion: z.number().int().positive(),
    include: z.boolean(),
  }),
  z.strictObject({ ...sprint, action: z.literal("sprint-start") }),
  z.strictObject({ ...sprint, action: z.literal("sprint-complete"), carryTo: id.nullable() }),
];
export const calendarQuery = z
  .strictObject({
    from: z.iso.date(),
    to: z.iso.date(),
    zone: z
      .string()
      .max(80)
      .refine((s) => IANAZone.isValidZone(s)),
  })
  .refine((c) => c.from <= c.to && Date.parse(c.to) - Date.parse(c.from) <= 41 * 86400000);
