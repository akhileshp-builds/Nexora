import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
const target = z
  .strictObject({
    kind: z.enum(["task", "project", "folder", "sheet", "resource"]),
    id,
    link: z
      .url()
      .max(2048)
      .regex(/^https:\/\//i)
      .optional(),
  })
  .refine((t) => (t.kind === "resource") === !!t.link);
export const change = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("visit"), target }),
  z.strictObject({ action: z.literal("star"), target, enabled: z.boolean() }),
  z.strictObject({ action: z.literal("limit"), limit: z.number().int().min(1).max(100) }),
]);
export const query = z.strictObject({
  view: z.enum(["starred", "recents", "activity", "search"]),
  q: z.string().trim().max(80).default(""),
  page: z.coerce.number().int().min(0).max(1000).default(0),
  projectId: id.optional(),
});
