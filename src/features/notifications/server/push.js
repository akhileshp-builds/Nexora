import "server-only";
import { sendNotification } from "web-push";
import { Notification, NotificationPreference } from "./notification.model.js";
import { Membership } from "../../workspaces/server/models/workspace.model.js";
import { visible } from "./notification.service.js";
export async function push(event) {
  if (event.type !== "notification.created" || !process.env.VAPID_PRIVATE_KEY) return;
  const { workspaceId, id: userId } = event.scope;
  const scope = { workspaceId, userId };
  const row = await Notification.findOne({ ...scope, deliveryId: event.eventId, readAt: null });
  if (!row) return;
  const actor = await Membership.findOne({
    ...scope,
    status: "active",
    generation: row.generation,
  });
  if (!actor || !(await visible(actor, row))) return;
  const prefs = await NotificationPreference.findOne({ ...scope, browser: true }).select(
    "+subscription",
  );
  if (!prefs?.subscription) return;
  try {
    await sendNotification(prefs.subscription, JSON.stringify({ workspaceId, id: event.eventId }), {
      TTL: 300,
      timeout: 3000,
      vapidDetails: {
        subject: process.env.VAPID_SUBJECT,
        publicKey: process.env.VAPID_PUBLIC_KEY,
        privateKey: process.env.VAPID_PRIVATE_KEY,
      },
    });
  } catch (error) {
    if ([404, 410].includes(error.statusCode))
      await NotificationPreference.updateOne(
        { ...scope, "subscription.endpoint": prefs.subscription.endpoint },
        { $unset: { subscription: 1 } },
      );
    else throw error;
  }
}
