import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
const requestId = z.uuid();
const target = { requestId, sessionId: id, version: z.number().int().positive() };
const text = z.string().trim().max(2000);
const date = z.iso.datetime();
export const timeCommand = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("check-in"),
    requestId,
    projectId: id,
    taskId: id.nullable(),
  }),
  ...["pause", "resume"].map((action) => z.strictObject({ ...target, action: z.literal(action) })),
  z.strictObject({
    ...target,
    action: z.literal("checkout"),
    summary: text.min(1),
    blockers: text.optional(),
    nextSteps: text.optional(),
  }),
  z.strictObject({
    ...target,
    action: z.literal("correct"),
    index: z.number().int().nonnegative(),
    start: date,
    end: date,
    reason: text.min(1),
  }),
  z.strictObject({ ...target, action: z.literal("decide"), approve: z.boolean() }),
]);
export const period = z
  .strictObject({ start: date, end: date, userId: id.optional() })
  .refine(
    ({ start, end }) =>
      Date.parse(end) > Date.parse(start) && Date.parse(end) - Date.parse(start) <= 32 * 86400000,
  );
