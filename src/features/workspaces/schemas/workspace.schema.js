import { z } from "zod";
import { email } from "../../identity/schemas/auth.schema.js";
import { roles, permissions } from "../permissions.js";
export const id = z.string().regex(/^[a-f\d]{24}$/);
export const name = z.string().trim().min(1).max(80);
const access = {
  role: z.enum(Object.keys(roles)),
  permissions: z
    .array(z.enum(Object.keys(permissions)))
    .max(7)
    .refine((items) => new Set(items).size === items.length),
};
const target = { id, version: z.number().int().positive() };
export const commands = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("create"), name }),
  z.strictObject({ action: z.literal("project"), name }),
  z.strictObject({ action: z.literal("rename"), name, revision: z.number().int().nonnegative() }),
  z.strictObject({ action: z.literal("invite"), email, ...access }),
  z.strictObject({ action: z.literal("edit"), ...target, ...access }),
  ...["suspend", "restore", "remove", "cancel", "resend", "accept"].map((action) =>
    z.strictObject({ action: z.literal(action), ...target }),
  ),
]);
