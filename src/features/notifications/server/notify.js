import "server-only";
import { Workspace, Membership } from "../../workspaces/server/models/workspace.model.js";
import { Notification, NotificationPreference } from "./notification.model.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
export async function notify(session, workspaceId, recipients, event) {
  if (await Workspace.exists({ _id: workspaceId, "policy.disabled": event.type }).session(session))
    return;
  const ids = [...new Set(recipients.filter(Boolean).map(String))];
  const members = await Membership.find({
    workspaceId,
    userId: { $in: ids },
    status: "active",
  }).session(session);
  for (const member of members) {
    const preference = await NotificationPreference.findOne({
      workspaceId,
      userId: member.userId,
    }).session(session);
    if (event.type !== "news" && preference?.disabled.includes(event.type)) continue;
    const result = await Notification.updateOne(
      { workspaceId, userId: member.userId, eventKey: event.eventKey },
      {
        $setOnInsert: {
          ...event,
          workspaceId,
          userId: member.userId,
          generation: member.generation,
        },
      },
      { upsert: true, session },
    );
    if (result.upsertedCount) {
      const event = await enqueue(
        session,
        "notification.created",
        workspaceId,
        "user",
        member.userId,
      );
      if (preference?.browser)
        await Notification.updateOne(
          { _id: result.upsertedId },
          { $set: { deliveryId: event.eventId } },
          { session },
        );
    }
  }
}
