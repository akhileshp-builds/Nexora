import { z } from "zod";
import { email, password } from "../../identity/schemas/auth.schema.js";
import { id } from "../../workspaces/schemas/workspace.schema.js";
const image = z
  .string()
  .max(150000)
  .regex(/^(?:data:image\/(?:jpeg|webp);base64,[a-zA-Z0-9+/]+=*)?$/);
const version = z.number().int().nonnegative();
const text = z.string().trim().max(100);
const flag = z.boolean();
const preferences = z.strictObject({
  theme: z.enum(["system", "light", "dark"]),
  navigation: z.enum(["expanded", "compact"]),
  inbox: z.enum(["open", "closed"]),
  timezone: z
    .string()
    .max(70)
    .refine((value) => {
      try {
        new Intl.DateTimeFormat("en", { timeZone: value });
        return true;
      } catch {
        return false;
      }
    }),
  dateFormat: z.enum(["yyyy-MM-dd", "dd/MM/yyyy", "MM/dd/yyyy"]),
  timeFormat: z.enum(["24", "12"]),
  presence: flag,
  lastSeen: flag,
  receipts: flag,
  typing: flag,
});
export const policy = z.strictObject({
  priority: z.enum(["low", "normal", "high", "urgent"]),
  visibility: z.enum(["private", "workspace"]),
  inviteDays: z.number().int().min(1).max(30),
  reminderHours: z.number().int().min(1).max(48),
  recentDays: z.number().int().min(1).max(3650),
  disabled: z
    .array(
      z.enum(["message", "mention", "contact", "task", "deadline", "project", "member", "time"]),
    )
    .max(8),
});
const currentPassword = z.string().min(1).max(128);
export const command = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("appearance"),
    preferences: preferences.pick({ theme: true, inbox: true, navigation: true }).partial(),
  }),
  z.strictObject({
    action: z.literal("profile"),
    version,
    displayName: text.min(1),
    designation: text,
    department: text,
    image,
    preferences,
  }),
  z.strictObject({
    action: z.literal("workspace"),
    workspaceId: id,
    version,
    name: z.string().trim().min(2).max(80),
    logo: image,
    policy,
  }),
  z.strictObject({ action: z.literal("password"), currentPassword, password }),
  z.strictObject({ action: z.literal("email"), currentPassword, email }),
  z.strictObject({ action: z.literal("confirm"), code: z.string().regex(/^\d{8}$/) }),
  z.strictObject({ action: z.literal("revoke"), sessionId: z.string().regex(/^[a-f0-9]{64}$/) }),
  z.strictObject({ action: z.literal("logout"), all: flag }),
]);
