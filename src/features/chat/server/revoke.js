import "server-only";
import { Direct } from "./chat.model.js";
import { ConversationGrant } from "../../realtime/server/outbox.model.js";
import { enqueue } from "../../realtime/server/outbox.service.js";
export async function revokeContacts(workspaceId, userId, session) {
  const rows = await Direct.find({
    workspaceId,
    "people.userId": userId,
    state: { $ne: "closed" },
  }).session(session);
  if (!rows.length) return;
  const ids = rows.map((r) => r._id);
  await Direct.updateMany(
    { workspaceId, _id: { $in: ids } },
    { $set: { state: "closed", presenceId: null }, $inc: { version: 1 } },
    { session },
  );
  await ConversationGrant.updateMany(
    { workspaceId, conversationId: { $in: ids } },
    { $set: { active: false, presenceId: null } },
    { session },
  );
  for (const row of rows)
    await enqueue(
      session,
      "contact.updated",
      workspaceId,
      "user",
      row.people.find((p) => String(p.userId) !== String(userId)).userId,
    );
}
