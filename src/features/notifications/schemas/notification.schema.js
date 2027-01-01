import { z } from "zod";
import { id } from "../../workspaces/schemas/workspace.schema.js";
export const command = z.discriminatedUnion("action", [
  z.strictObject({ action: z.literal("read"), id }),
  z.strictObject({ action: z.literal("acknowledge"), id }),
  z.strictObject({ action: z.literal("all") }),
  z.strictObject({
    action: z.literal("preferences"),
    sound: z.boolean(),
    browser: z.boolean(),
    subscription: z
      .strictObject({
        endpoint: z
          .url()
          .max(2048)
          .regex(
            /^https:\/\/(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com)\//,
          ),
        expirationTime: z.number().nullable().optional(),
        keys: z.strictObject({
          auth: z.string().regex(/^[\w-]{22}$/),
          p256dh: z.string().regex(/^[\w-]{87}$/),
        }),
      })
      .nullable()
      .optional(),
    disabled: z.array(z.string().max(30)).max(20),
  }),
  z
    .strictObject({
      action: z.literal("announce"),
      title: z.string().trim().min(1).max(150),
      message: z.string().trim().min(1).max(8000),
      priority: z.enum(["Normal", "Important", "Urgent"]),
      audience: z.array(id).max(500),
      attachments: z.array(z.url().regex(/^https:\/\//)).max(10),
      pinned: z.boolean(),
      publishAt: z.iso.datetime(),
      expiresAt: z.iso.datetime().nullable(),
    })
    .refine((c) => !c.expiresAt || Date.parse(c.expiresAt) > Date.parse(c.publishAt)),
]);
