import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
import { email } from "../../identity/schemas/auth.schema.js";
export const emojis = ["👍", "❤️", "😂", "🎉", "👀"];
const seq = z.number().int().positive();
const body = z.string().trim().min(1).max(4000);
const target = { conversationId: id };
const profile = { name: z.string().trim().min(1).max(90), description: z.string().trim().max(600) };
const management = { ...target, version: seq };
export const chatCommand = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("request"), email }),
  z.strictObject({ action: z.literal("group"), ...profile, members: z.array(id).min(1).max(99) }),
  z.strictObject({ action: z.literal("project"), projectId: id }),
  z.strictObject({
    action: z.literal("profile"),
    ...management,
    ...profile,
    image: id.nullable().optional(),
  }),
  z.strictObject({ action: z.literal("leave"), ...management }),
  ...["add", "kick", "promote", "demote", "transfer"].map((action) =>
    z.strictObject({ action: z.literal(action), ...management, userId: id }),
  ),
  z.strictObject({ action: z.literal("pin"), ...target, seq, version: seq, value: z.boolean() }),
  z.strictObject({
    action: z.literal("convert"),
    ...target,
    seq,
    version: seq,
    projectId: id,
    title: z.string().trim().min(1).max(180),
  }),
  ...["accept", "reject", "cancel", "remove"].map((action) =>
    z.strictObject({ action: z.literal(action), ...target, version: seq }),
  ),
  z.strictObject({
    action: z.literal("send"),
    ...target,
    body,
    clientId: z.uuid(),
    replyTo: seq.optional(),
    mentions: z.array(id).max(25).optional(),
    attachment: id.optional(),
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
