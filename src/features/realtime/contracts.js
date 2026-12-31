import { z } from "zod";
const id = z.string().regex(/^[a-f0-9]{24}$/);
export const eventScopes = {
  "task.created": ["project"],
  "task.updated": ["project"],
  "task.assigned": ["project"],
  "project.updated": ["project", "workspace", "user"],
  "member.joined": ["workspace"],
  "message.created": ["conversation"],
  "message.read": ["conversation"],
  "contact.requested": ["user"],
  "contact.updated": ["user"],
  "message.updated": ["conversation"],
  "notification.created": ["user"],
  "announcement.published": ["workspace"],
  "work-session.updated": ["user"],
};
export const scopeSchema = z
  .strictObject({
    workspaceId: id,
    kind: z.enum(["workspace", "project", "conversation", "user"]),
    id,
  })
  .refine((s) => s.kind !== "workspace" || s.id === s.workspaceId);
export function channelName(scope) {
  const { workspaceId, kind, id } = scopeSchema.parse(scope);
  return ["nexora", "v1", workspaceId, kind, id].join(":");
}
// Invalidation signals carry no business content. Consumers re-read under current ACLs.
export const envelope = z
  .strictObject({
    eventId: z.uuid(),
    type: z.enum(Object.keys(eventScopes)),
    scope: scopeSchema,
    sequence: z.number().int().positive(),
    timestamp: z.iso.datetime(),
    payload: z.strictObject({}),
  })
  .refine((e) => eventScopes[e.type].includes(e.scope.kind));
