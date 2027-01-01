import "server-only";
import { User } from "../../identity/server/models/user.model.js";
import { prepare } from "../../workspaces/server/models/workspace.model.js";
import { membership, visibleProjects } from "../../projects/server/project.service.js";
import { ConversationGrant } from "./outbox.model.js";
import { channelName } from "../contracts.js";
export async function tokenParams(workspaceId, userId) {
  await prepare();
  const actor = await membership(workspaceId, userId);
  const projects = await visibleProjects(workspaceId, actor);
  const conversations = await ConversationGrant.find({
    workspaceId,
    userId,
    generation: actor.generation,
    active: true,
  });
  const visible =
    (await User.findById(userId).select("preferences"))?.preferences?.presence !== false;
  const capability = {};
  function allow(kind, id) {
    capability[channelName({ workspaceId, kind, id: String(id) })] = ["subscribe"];
  }
  allow("workspace", workspaceId);
  allow("user", userId);
  for (const p of projects) allow("project", p._id);
  for (const grant of conversations) {
    allow("conversation", grant.conversationId);
    if (visible && grant.presenceId)
      capability["nexora:v1:" + workspaceId + ":presence:" + grant.presenceId] = [
        "presence",
        "subscribe",
      ];
  }
  return { clientId: userId, ttl: 120000, capability };
}
