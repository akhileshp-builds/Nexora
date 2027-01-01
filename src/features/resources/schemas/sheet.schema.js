import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
export const types = ["text", "number", "url", "date", "dropdown", "checkbox", "status"];
export const template = [
  "Prototype Name",
  "Category",
  "Description",
  "Owner",
  "Demo URL",
  "Repository URL",
  "Deployment URL",
  "Status",
  "Created Date",
  "Last Updated",
].map((name, i) => ({
  name,
  type: i < 4 ? "text" : i < 7 ? "url" : i === 7 ? "status" : "date",
  options: i === 7 ? ["Draft", "In review", "Live", "Retired"] : [],
}));
const name = z.string().trim().min(1).max(100);
const link = z
  .url()
  .max(2048)
  .regex(/^https:\/\//i)
  .refine((v) => URL.canParse(v) && !new URL(v).username && !new URL(v).password);
const column = z
  .strictObject({ name, type: z.enum(types), options: z.array(name).max(40) })
  .refine((c) => !["status", "dropdown"].includes(c.type) || c.options.length > 0);
const cells = {
  text: z.string(),
  number: z
    .string()
    .regex(/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i)
    .refine((x) => Number.isFinite(Number(x))),
  date: z.iso.date(),
  checkbox: z.enum(["true", "false"]),
  url: link,
};
export const sheet = z
  .strictObject({
    name,
    folderId: id.nullable(),
    access: z.enum(["shared", "readonly", "private"]),
    attachments: z.array(link).max(12),
    columns: z.array(column).min(1).max(24),
    rows: z.array(z.array(z.string().max(2048)).max(24)).max(500),
  })
  .superRefine((v, ctx) => {
    const fail = (message) => ctx.addIssue({ code: "custom", message });
    if (new Set(v.columns.map((c) => c.name.toLowerCase())).size !== v.columns.length)
      fail("Column names must be unique.");
    for (const [i, row] of v.rows.entries()) {
      if (row.length !== v.columns.length) return fail("Check the number of columns.");
      for (const [j, value] of row.entries()) {
        const col = v.columns[j];
        if (value && !(cells[col.type]?.safeParse(value).success ?? col.options.includes(value)))
          return fail("Check row " + (i + 1) + ", " + col.name + " (" + col.type + ").");
      }
    }
    if (new TextEncoder().encode(JSON.stringify(v)).length > 200 * 1024)
      fail("Sheet exceeds 200 KiB.");
  });
const base = { projectId: id.nullable() };
const existing = { ...base, id, version: z.number().int().positive() };
export const query = z.strictObject({
  projectId: id.optional(),
  id: id.optional(),
  page: z.coerce.number().int().min(0).max(9).default(0),
});
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    ...base,
    action: z.literal("create"),
    name,
    folderId: id.nullable(),
    prototype: z.boolean(),
  }),
  z.strictObject({ ...existing, action: z.literal("save"), sheet }),
  z.strictObject({ ...existing, action: z.enum(["duplicate", "archive", "restore"]) }),
]);
