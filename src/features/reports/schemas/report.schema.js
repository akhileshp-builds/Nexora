import { z } from "zod";
import { IANAZone } from "luxon";
import { id } from "../../workspaces/schemas/workspace.schema.js";
import { priorities, statuses } from "../../tasks/workflow.js";
export const reportQuery = z
  .strictObject({
    from: z.iso.date(),
    to: z.iso.date(),
    zone: z
      .string()
      .max(80)
      .refine((v) => IANAZone.isValidZone(v)),
    project: id.optional(),
    member: id.optional(),
    priority: z.enum(priorities).optional(),
    status: z.enum(statuses).optional(),
  })
  .refine((q) => q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) <= 365 * 86400000);
