import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
import { email } from "../../identity/schemas/auth.schema.js";
export const emojis = ["👍", "❤️", "😂", "🎉", "👀"];
const seq = z.number().int().positive();
const body = z.string().trim().min(1).max(4000);
const target = { conversationId: id };
export const chatCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("request"), email }),
  ...["accept", "reject", "cancel", "remove"].map((action) =>
    z.strictObject({ action: z.literal(action), ...target, version: seq }),
  ),
  z.strictObject({
    action: z.literal("send"),
    ...target,
    body,
    clientId: z.uuid(),
    replyTo: seq.optional(),
  }),
  z.strictObject({ action: z.literal("receipt"), ...target, seq, read: z.boolean() }),
  z.strictObject({
    action: z.literal("preference"),
    ...target,
    key: z.enum(["muted", "pinned"]),
    value: z.boolean(),
  }),
  z.strictObject({ action: z.literal("react"), ...target, seq, emoji: z.enum(emojis).nullable() }),
  z.strictObject({ action: z.literal("edit"), ...target, seq, body, version: seq }),
  z.strictObject({ action: z.literal("delete"), ...target, seq, version: seq }),
  z.strictObject({
    action: z.literal("pulse"),
    status: z.enum(["online", "away", "busy", "offline"]),
    typing: id.nullable(),
  }),
]);
export const historyQuery = z.strictObject({
  conversationId: id,
  before: z.coerce.number().int().positive().optional(),
  search: z.string().trim().max(100).optional(),
});
